import { ANONYMOUS_LABEL } from "@/lib/domain/requests";
import { fmtDateTime } from "@/lib/format";
import { MessageForm } from "./client";

type ThreadMessage = {
  id: number;
  body: string;
  internal: boolean;
  createdAt: Date;
  author: { id: string; name: string } | null;
};

/**
 * Хаалттай хүсэлтийн харилцан яриа (А/106-ийн 7.3.2).
 *
 * Хэн харж байгаагаас хамаарч нэрийг өөрөөр харуулна:
 *   • илгээгчид — нэгжийн ажилтны нэр биш, зөвхөн нэгжийн нэр
 *     (албан хариу шиг байгууллагын нэрээр);
 *   • нэгж, модераторт — нэрээ нууцалсан илгээгчийг нууц шошгоор.
 * Дотоод тэмдэглэл илгээгчид огт дамжихгүй.
 */
export function MessageThread({
  requestId,
  viewer,
  messages,
  request,
  unitName,
  canPost,
}: {
  requestId: number;
  viewer: "author" | "staff";
  messages: ThreadMessage[];
  request: { anonymous: boolean; authorId: string | null };
  unitName: string | null;
  canPost: boolean;
}) {
  const visible = viewer === "author" ? messages.filter((m) => !m.internal) : messages;

  function who(m: ThreadMessage): string {
    const fromAuthor = m.author !== null && m.author.id === request.authorId;
    if (viewer === "author") return fromAuthor ? "Та" : (unitName ?? "Хариуцсан нэгж");
    if (fromAuthor) return request.anonymous ? ANONYMOUS_LABEL : `${m.author!.name} (илгээгч)`;
    return m.author?.name ?? "Систем";
  }

  return (
    <section className="card p-4 sm:p-5 space-y-4" aria-labelledby={`thread-${requestId}`}>
      <div>
        <h3 id={`thread-${requestId}`} className="sec-title">
          Харилцан яриа
        </h3>
        <p className="hint mt-1">
          {viewer === "author"
            ? "Хариуцсан нэгж тодруулга асуувал энд хариулна. Мессеж нь хариу өгөх хугацааг зогсоохгүй."
            : "Илгээгчээс нэмэлт мэдээлэл асуух, эсвэл нэгжийн дотоод тэмдэглэл үлдээх. Хугацаа үргэлжлэн тоологдоно."}
        </p>
      </div>

      {visible.length === 0 ? (
        <p className="text-[14px] text-ink3">Мессеж алга байна.</p>
      ) : (
        <ol className="thread">
          {visible.map((m) => {
            const mine = viewer === "author"
              ? m.author?.id === request.authorId
              : m.author?.id !== request.authorId;
            return (
              <li key={m.id} className="thread-msg" data-mine={mine} data-internal={m.internal}>
                <div className="thread-meta">
                  <span className="font-medium text-ink2">{who(m)}</span>
                  <span>·</span>
                  <time dateTime={m.createdAt.toISOString()}>
                    {fmtDateTime(m.createdAt.toISOString())}
                  </time>
                  {m.internal && <span className="badge badge-amber">дотоод тэмдэглэл</span>}
                </div>
                <p className="thread-body">{m.body}</p>
              </li>
            );
          })}
        </ol>
      )}

      {canPost ? (
        <MessageForm requestId={requestId} allowInternal={viewer === "staff"} />
      ) : (
        <p className="hint">Хүсэлт хаагдсан тул шинэ мессеж бичих боломжгүй.</p>
      )}
    </section>
  );
}
