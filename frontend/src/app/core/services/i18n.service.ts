import { Injectable, signal } from '@angular/core';

export type AppLang = 'EN' | 'HI' | 'MR';

const STORAGE_KEY = 'bisi_app_lang';

const TRANSLATIONS: Record<AppLang, Record<string, string>> = {
  EN: {
    'nav.dashboard': 'Dashboard',
    'nav.groups': 'BISI Groups',
    'nav.cycles': 'Cycles',
    'nav.payments': 'Payments',
    'nav.draws': 'Lucky Draw',
    'nav.payouts': 'Payouts',
    'nav.members': 'Members',
    'nav.notifications': 'Notifications',
    'nav.reports': 'Reports',
    'nav.signout': 'Sign out',
    'topbar.welcome': 'Welcome back',
    'nav.privacy': 'Privacy',
    'nav.terms': 'Terms',
    'nav.contact': 'Contact',
  },
  HI: {
    'nav.dashboard': 'डैशबोर्ड',
    'nav.groups': 'बीसी ग्रुप',
    'nav.cycles': 'चक्र (Cycles)',
    'nav.payments': 'भुगतान',
    'nav.draws': 'लकी ड्रॉ',
    'nav.payouts': 'पेआउट',
    'nav.members': 'सदस्य',
    'nav.notifications': 'सूचनाएं',
    'nav.reports': 'रिपोर्ट्स',
    'nav.signout': 'लॉग आउट',
    'topbar.welcome': 'स्वागत है',
    'nav.privacy': 'गोपनीयता',
    'nav.terms': 'नियम',
    'nav.contact': 'संपर्क',
  },
  MR: {
    'nav.dashboard': 'डॅशबोर्ड',
    'nav.groups': 'भिशी ग्रुप',
    'nav.cycles': 'फेऱ्या (Cycles)',
    'nav.payments': 'पेमेंट्स',
    'nav.draws': 'लकी ड्रॉ',
    'nav.payouts': 'पेआउट',
    'nav.members': 'सभासद',
    'nav.notifications': 'सूचना',
    'nav.reports': 'अहवाल',
    'nav.signout': 'लॉग आउट',
    'topbar.welcome': 'स्वागत आहे',
    'nav.privacy': 'गोपनीयता',
    'nav.terms': 'अटी',
    'nav.contact': 'संपर्क',
  },
};

@Injectable({ providedIn: 'root' })
export class I18nService {
  readonly lang = signal<AppLang>(this.loadInitial());

  private loadInitial(): AppLang {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)?.toUpperCase();
      if (saved === 'EN' || saved === 'HI' || saved === 'MR') return saved;
    } catch {}
    return 'EN';
  }

  setLang(next: AppLang): void {
    this.lang.set(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {}
  }

  t(key: string, fallback = key): string {
    return TRANSLATIONS[this.lang()][key] ?? TRANSLATIONS['EN'][key] ?? fallback;
  }
}
