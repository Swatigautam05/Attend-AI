import nodemailer from "nodemailer";

function getTransporter() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

export async function sendSickLeaveEmail({
  recipients,
  studentName,
  studentRoll,
  studentEmail,
  startDate,
  endDate,
  daysCount,
  reason,
}) {
  const toList = (recipients || [])
    .map((r) => r?.email)
    .filter(Boolean);

  if (toList.length === 0) {
    return { sent: false, reason: "NO_RECIPIENTS" };
  }

  const fromAddress =
    process.env.SMTP_FROM || process.env.SMTP_USER || "noreply@attendai.local";
  const subject = `[AttendAI] Sick Leave Request (${daysCount} days) - ${studentName}`;
  const startStr = new Date(startDate).toLocaleDateString();
  const endStr = new Date(endDate).toLocaleDateString();

  const text = [
    `Hello,`,
    ``,
    `A student has submitted a sick leave application for more than 3 days:`,
    `- Student: ${studentName} (${studentRoll || "N/A"})`,
    `- Email: ${studentEmail || "N/A"}`,
    `- Dates: ${startStr} to ${endStr} (${daysCount} days)`,
    `- Reason: ${reason}`,
    ``,
    `Please log in to the AttendAI Teacher Dashboard to review and approve/reject this request.`,
  ].join("\n");

  const transporter = getTransporter();
  if (!transporter) {
    console.info(
      `[Mailer] SMTP not configured. Would send email to [${toList.join(", ")}]:\n${subject}\n${text}`
    );
    return { sent: false, reason: "SMTP_NOT_CONFIGURED", recipients: toList };
  }

  try {
    await transporter.sendMail({
      from: fromAddress,
      to: toList.join(", "),
      subject,
      text,
    });
    return { sent: true, recipients: toList };
  } catch (err) {
    console.error("[Mailer] Failed to send sick leave email:", err);
    return { sent: false, reason: err.message, recipients: toList };
  }
}
