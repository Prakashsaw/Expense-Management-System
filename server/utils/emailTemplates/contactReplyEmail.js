const { escapeHtml, wrapEmailTemplate } = require("./emailLayoutHelper");
const CLIENT_URL = require("../baseURL");

const contactReplyEmail = ({
  userName,
  originalMessage,
  replyMessage,
  repliedByName,
}) => {
  const safeName = escapeHtml(userName || "there");
  const safeOriginal = escapeHtml(originalMessage || "").replace(/\n/g, "<br />");
  const safeReply = escapeHtml(replyMessage || "").replace(/\n/g, "<br />");
  const safeAdmin = escapeHtml(repliedByName || "ExpensePro Support Team");

  const bodyHtml = `<p>Hi <strong style="color:#2563eb;">${safeName}</strong>,</p>
    <p>Thank you for reaching out to <strong>ExpensePro</strong>. Here is our response to your inquiry:</p>
    <div style="background:#f8fafc;border-left:4px solid #2563eb;border-radius:8px;padding:16px 18px;margin:18px 0;color:#0f172a;font-size:14.5px;line-height:1.65;">
      ${safeReply}
    </div>
    <p style="font-size:13px;color:#475569;margin-top:20px;"><strong>Your original message:</strong></p>
    <div style="background:#f1f5f9;border-radius:8px;padding:12px 16px;color:#475569;font-size:13px;line-height:1.55;font-style:italic;">
      ${safeOriginal}
    </div>
    <p style="margin-top:22px;font-size:14px;color:#334155;">
      Best regards,<br />
      <strong>${safeAdmin}</strong><br />
      ExpensePro Support Team
    </p>
    <p style="text-align:center;margin:22px 0 4px;">
      <a href="${CLIENT_URL}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:10px 22px;border-radius:8px;font-weight:600;font-size:13.5px;">Visit ExpensePro</a>
    </p>`;

  return wrapEmailTemplate({
    title: "Response from ExpensePro Support",
    headerBg: "linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)",
    headerTitle: "ExpensePro Support Reply",
    bodyHtml,
  });
};

module.exports = contactReplyEmail;
