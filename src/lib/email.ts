export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

const sentEmailsInMemory: EmailMessage[] = [];

export async function sendEmail(message: EmailMessage): Promise<void> {
  sentEmailsInMemory.push(message);
  if (process.env.NODE_ENV !== "test") {
    // Log without printing raw tokens in production; helpful for local dev verification
    console.info(`[EMAIL_DEV] to=${message.to} subject="${message.subject}"`);
    if (process.env.NODE_ENV === "development") {
      console.info(message.text);
    }
  }
}

export function getRecentDevEmails(): EmailMessage[] {
  return [...sentEmailsInMemory];
}
