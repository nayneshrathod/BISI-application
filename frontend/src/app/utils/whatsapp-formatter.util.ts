import { PaymentMode, TemplateLanguage } from '../core/models/bisi.models';

export interface PaymentSharePayload {
  memberName: string;
  amount: number;
  mode: PaymentMode;
  groupName: string;
  cycleNumber: number;
  collectedAmount: number;
  totalDue: number;
}

export interface DrawSharePayload {
  groupName: string;
  cycleNumber: number;
  winnerName: string;
  slotNumber: number;
  totalPot: number;
}

export interface ReminderSharePayload {
  memberName: string;
  groupName: string;
  cycleNumber: number;
  amount: number;
  dueDate: string;
}

function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatPaymentWhatsAppMessage(
  p: PaymentSharePayload,
  lang: TemplateLanguage = 'EN'
): string {
  const modeLabel = p.mode === 'BANK_TRANSFER' ? 'Bank Transfer' : p.mode;
  const amt = formatInr(p.amount);
  const col = formatInr(p.collectedAmount);
  const tot = formatInr(p.totalDue);

  switch (lang) {
    case 'HI':
      return `✅ *${p.memberName}* ने *${p.groupName}* (चक्र #${p.cycleNumber}) के लिए ${modeLabel} द्वारा *${amt}* जमा किए।\n📊 कुल जमा: *${col} / ${tot}*`;
    case 'MR':
      return `✅ *${p.memberName}* यांनी *${p.groupName}* (हप्ता #${p.cycleNumber}) साठी ${modeLabel} द्वारे *${amt}* जमा केले.\n📊 एकूण जमा: *${col} / ${tot}*`;
    default:
      return `✅ *${p.memberName}* paid *${amt}* via ${modeLabel} for *${p.groupName}* Cycle #${p.cycleNumber}\n📊 Collected: *${col} / ${tot}*`;
  }
}

export function formatDrawWinnerMessage(
  d: DrawSharePayload,
  lang: TemplateLanguage = 'EN'
): string {
  const pot = formatInr(d.totalPot);
  switch (lang) {
    case 'HI':
      return `🎉 *लकी ड्रॉ विजेता!* \n*${d.groupName}* — चक्र #${d.cycleNumber}\n🏆 विजेता: *${d.winnerName}* (स्लॉट #${d.slotNumber})\n💰 कुल राशि: *${pot}*`;
    case 'MR':
      return `🎉 *लकी ड्रॉ विजेता!*\n*${d.groupName}* — हप्ता #${d.cycleNumber}\n🏆 विजेता: *${d.winnerName}* (स्लॉट #${d.slotNumber})\n💰 एकूण रक्कम: *${pot}*`;
    default:
      return `🎉 *Lucky Draw Winner!*\n*${d.groupName}* — Cycle #${d.cycleNumber}\n🏆 Winner: *${d.winnerName}* (Slot #${d.slotNumber})\n💰 Total Pot: *${pot}*`;
  }
}

export function formatReminderMessage(
  r: ReminderSharePayload,
  lang: TemplateLanguage = 'EN'
): string {
  const amt = formatInr(r.amount);
  switch (lang) {
    case 'HI':
      return `⏰ *किस्त रिमाइंडर*\nनमस्ते ${r.memberName}, *${r.groupName}* (चक्र #${r.cycleNumber}) की *${amt}* की किस्त *${r.dueDate}* तक देय है। कृपया समय पर भुगतान करें।`;
    case 'MR':
      return `⏰ *हप्ता स्मरणपत्र*\nनमस्कार ${r.memberName}, *${r.groupName}* (हप्ता #${r.cycleNumber}) चा *${amt}* चा हप्ता *${r.dueDate}* पर्यंत देय आहे. कृपया वेळेवर जमा करा.`;
    default:
      return `⏰ *Payment Reminder*\nHi ${r.memberName}, your installment of *${amt}* for *${r.groupName}* Cycle #${r.cycleNumber} is due on *${r.dueDate}*. Please pay on time.`;
  }
}

export function buildWhatsAppShareUrl(message: string, phone?: string): string {
  const encoded = encodeURIComponent(message);
  if (phone) {
    const digits = phone.replace(/\D/g, '');
    const normalized = digits.length === 10 ? `91${digits}` : digits;
    return `https://wa.me/${normalized}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}
