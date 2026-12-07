import nodemailer, { type Transporter } from 'nodemailer';
import type { AppEnv } from '../config/env.js';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailSender {
  send: (msg: EmailMessage) => Promise<void>;
  sendVerificationEmail: (to: string, displayName: string, verifyUrl: string) => Promise<void>;
  sendPasswordResetEmail: (to: string, displayName: string, resetUrl: string) => Promise<void>;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createEmailService(
  env: AppEnv,
  customTransporter?: Pick<Transporter, 'sendMail'>,
): EmailSender {
  const transporter =
    customTransporter ??
    nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: false,
    });

  async function send(msg: EmailMessage): Promise<void> {
    await transporter.sendMail({
      from: env.SMTP_FROM,
      to: msg.to,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
    });
  }

function wrapBrandedEmail(title: string, bodyHtml: string): string {
  return `
    <div style="background:#F7FAFD;padding:24px 12px;font-family:Inter,Arial,sans-serif;color:#0B1F3A;">
      <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #DCE7F3;border-radius:12px;overflow:hidden;">
        <div style="background:#0B1F3A;padding:18px 24px;display:flex;align-items:center;gap:12px;">
          <svg width="32" height="32" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect width="128" height="128" rx="28" fill="#122A4A"/>
            <g stroke="#7CC4FF" stroke-width="6" stroke-linecap="round"><line x1="64" y1="22" x2="64" y2="106"/><line x1="27.6" y1="43" x2="100.4" y2="85"/><line x1="100.4" y1="43" x2="27.6" y2="85"/></g>
            <circle cx="64" cy="64" r="10" fill="#FFFFFF" stroke="#1A73C8" stroke-width="4"/>
          </svg>
          <span style="color:#FFFFFF;font-size:16px;font-weight:700;margin-left:10px;">SkillSwap</span>
        </div>
        <div style="padding:24px;">
          <h1 style="font-size:20px;margin:0 0 12px;color:#0B1F3A;">${title}</h1>
          ${bodyHtml}
        </div>
        <div style="background:#F7FAFD;border-top:1px solid #DCE7F3;padding:14px 24px;font-size:12px;color:#4A5D78;">
          <strong>Contact us:</strong>
          <a href="mailto:bhardwajtusharbworks@gmail.com" style="color:#1A73C8;text-decoration:none;">bhardwajtusharbworks@gmail.com</a>
          &bull; +91 7305593931
          &bull; <a href="https://www.linkedin.com/in/tushar-bhardwaj-55a240318" style="color:#1A73C8;text-decoration:none;">LinkedIn</a>
        </div>
      </div>
    </div>
  `;
}

  async function sendVerificationEmail(
    to: string,
    displayName: string,
    verifyUrl: string,
  ): Promise<void> {
    const safeName = escapeHtml(displayName);
    const safeUrl = escapeHtml(verifyUrl);
    await send({
      to,
      subject: 'Verify your SkillSwap email address',
      text: `Hi ${displayName},\n\nVerify your email by opening this link (expires in 24 hours):\n${verifyUrl}\n\nIf you did not create a SkillSwap account, ignore this email.`,
      html: wrapBrandedEmail(
        'Verify your SkillSwap email',
        `
          <p style="font-size:14px;line-height:1.5;color:#0B1F3A;">Hi ${safeName},</p>
          <p style="font-size:14px;line-height:1.5;color:#4A5D78;">Confirm your email address to activate your SkillSwap student account. This link expires in 24 hours.</p>
          <p style="margin:24px 0;">
            <a href="${safeUrl}" style="background:#1A73C8;color:#FFFFFF;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:600;display:inline-block;">Verify Email</a>
          </p>
          <p style="font-size:12px;color:#4A5D78;">If the button does not work, copy this URL: ${safeUrl}</p>
        `,
      ),
    });
  }

  async function sendPasswordResetEmail(
    to: string,
    displayName: string,
    resetUrl: string,
  ): Promise<void> {
    const safeName = escapeHtml(displayName);
    const safeUrl = escapeHtml(resetUrl);
    await send({
      to,
      subject: 'Reset your SkillSwap password',
      text: `Hi ${displayName},\n\nReset your password using this link (expires in 30 minutes):\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
      html: wrapBrandedEmail(
        'Reset your password',
        `
          <p style="font-size:14px;line-height:1.5;color:#0B1F3A;">Hi ${safeName},</p>
          <p style="font-size:14px;line-height:1.5;color:#4A5D78;">Use the link below to set a new password. It expires in 30 minutes and can only be used once.</p>
          <p style="margin:24px 0;">
            <a href="${safeUrl}" style="background:#1A73C8;color:#FFFFFF;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:600;display:inline-block;">Reset Password</a>
          </p>
          <p style="font-size:12px;color:#4A5D78;">If you did not request a reset, ignore this message.</p>
        `,
      ),
    });
  }

  return { send, sendVerificationEmail, sendPasswordResetEmail };
}
