import { createHash, createHmac } from "node:crypto";
import type { MemberType } from "../prisma";
import type { SsoClaims, SsoProvider } from "./provider";

/**
 * Жинхэнэ OpenID Connect нийлүүлэгч (ШУТИС-ийн нэгдсэн нэвтрэлт).
 *
 * Дараах орчны хувьсагч БҮГД тохируулагдсан үед идэвхжиж, туршилтын
 * (хуурамч) нэвтрэлт автоматаар хаагдана:
 *
 *   OIDC_ISSUER          https://auth.must.edu.mn/realms/must гэх мэт
 *   OIDC_CLIENT_ID       ШУТИС-ийн МТ-ийн төвөөс олгосон клиент
 *   OIDC_CLIENT_SECRET   клиентийн нууц
 *
 * Claim-ийн нэрс байгууллага бүрт өөр байдаг тул тохируулж болно:
 *
 *   OIDC_CLAIM_CODE      оюутны код / ажилтны дугаар   (анхдагч: preferred_username)
 *   OIDC_CLAIM_TYPE      student | teacher | staff      (анхдагч: member_type)
 *   OIDC_CLAIM_SCHOOL    бүрэлдэхүүн сургуулийн код     (анхдагч: school)
 *   OIDC_CLAIM_YEAR      оюутны курс                    (анхдагч: year)
 *   OIDC_CLAIM_POSITION  албан тушаал                   (анхдагч: position)
 *
 * Урсгал: authorization code + PKCE (S256). Код солих хүсэлт нь
 * серверээс токен цэг рүү шууд TLS-ээр явж, хэрэглэгчийн мэдээллийг
 * userinfo цэгээс авна (OIDC Core 3.1.3.7 — TLS-ээр шууд авсан тул ID
 * токены гарын үсгийг тусад нь шалгах шаардлагагүй). Хэрэглэгчийн нууц
 * үг энэ системд хэзээ ч дамжихгүй.
 */

type Discovery = {
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint: string;
};

export function oidcConfigured(): boolean {
  return Boolean(
    process.env.OIDC_ISSUER && process.env.OIDC_CLIENT_ID && process.env.OIDC_CLIENT_SECRET
  );
}

let discovery: Promise<Discovery> | null = null;

function discover(): Promise<Discovery> {
  if (!discovery) {
    const issuer = process.env.OIDC_ISSUER!.replace(/\/+$/, "");
    discovery = fetch(`${issuer}/.well-known/openid-configuration`, {
      signal: AbortSignal.timeout(10_000),
    })
      .then(async (r) => {
        if (!r.ok) throw new Error(`OIDC discovery ${r.status}`);
        return (await r.json()) as Discovery;
      })
      .catch((e) => {
        discovery = null; // дараагийн оролдлогод дахин татна
        throw e;
      });
  }
  return discovery;
}

/** PKCE verifier-ийг state-ээс серверийн нууцаар гаргана — cookie нэмэхгүй. */
function verifierFor(state: string): string {
  return createHmac("sha256", process.env.OIDC_CLIENT_SECRET!)
    .update(`pkce:${state}`)
    .digest("base64url");
}

function challengeFor(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

function claim(obj: Record<string, unknown>, envName: string, fallback: string): unknown {
  return obj[process.env[envName] || fallback];
}

export function mapClaims(c: Record<string, unknown>): SsoClaims | null {
  const sub = typeof c.sub === "string" ? c.sub : null;
  const code = String(claim(c, "OIDC_CLAIM_CODE", "preferred_username") ?? "").trim().toUpperCase();
  if (!sub || !code) return null;

  const rawType = String(claim(c, "OIDC_CLAIM_TYPE", "member_type") ?? "").toLowerCase();
  const memberType: MemberType =
    rawType.startsWith("teach") || rawType === "багш"
      ? "TEACHER"
      : rawType.startsWith("staff") || rawType.startsWith("employee") || rawType === "ажилтан"
        ? "STAFF"
        : "STUDENT";

  const name =
    (typeof c.name === "string" && c.name) ||
    [c.family_name, c.given_name].filter((x) => typeof x === "string" && x).join(" ") ||
    code;
  const school = claim(c, "OIDC_CLAIM_SCHOOL", "school");
  const year = Number(claim(c, "OIDC_CLAIM_YEAR", "year") ?? 0);

  return {
    sub,
    code,
    name,
    email: typeof c.email === "string" ? c.email : "",
    memberType,
    schoolCode: typeof school === "string" && school ? school.toUpperCase() : null,
    position: String(claim(c, "OIDC_CLAIM_POSITION", "position") ?? ""),
    year: memberType === "STUDENT" && Number.isInteger(year) && year > 0 && year < 10 ? year : 0,
  };
}

export const oidcProvider: SsoProvider = {
  id: "must-oidc",
  displayName: "ШУТИС нэгдсэн нэвтрэлт",

  async authorizationUrl(state, redirectUri) {
    const d = await discover();
    const p = new URLSearchParams({
      response_type: "code",
      client_id: process.env.OIDC_CLIENT_ID!,
      redirect_uri: redirectUri,
      scope: process.env.OIDC_SCOPE || "openid profile email",
      state,
      code_challenge: challengeFor(verifierFor(state)),
      code_challenge_method: "S256",
    });
    return `${d.authorization_endpoint}?${p}`;
  },

  async exchange(code, { state, redirectUri }) {
    try {
      const d = await discover();
      const body = new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: process.env.OIDC_CLIENT_ID!,
        client_secret: process.env.OIDC_CLIENT_SECRET!,
        code_verifier: verifierFor(state),
      });
      const tok = await fetch(d.token_endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      if (!tok.ok) {
        console.error("[oidc] token", tok.status, (await tok.text()).slice(0, 200));
        return null;
      }
      const { access_token } = (await tok.json()) as { access_token?: string };
      if (!access_token) return null;

      const info = await fetch(d.userinfo_endpoint, {
        headers: { Authorization: `Bearer ${access_token}`, Accept: "application/json" },
        signal: AbortSignal.timeout(10_000),
      });
      if (!info.ok) {
        console.error("[oidc] userinfo", info.status);
        return null;
      }
      return mapClaims((await info.json()) as Record<string, unknown>);
    } catch (e) {
      console.error("[oidc]", e instanceof Error ? e.message : e);
      return null;
    }
  },
};
