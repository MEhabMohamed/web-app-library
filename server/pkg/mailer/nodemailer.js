import nodemailer from 'nodemailer';

export function createMailer({ user, pass }) {
  if (!user || !pass) {
    return {
      isConfigured: false,
      async sendMail() {
        return { skipped: true };
      },
    };
  }
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass },
  });
  return {
    isConfigured: true,
    sendMail(options) {
      return transporter.sendMail({ from: user, ...options });
    },
  };
}

