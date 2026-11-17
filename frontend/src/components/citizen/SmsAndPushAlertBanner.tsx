'use client';

import React, { useEffect, useState } from 'react';
import { Bell, BellRing, CheckCircle2, MessageSquare, ShieldCheck, Trash2 } from 'lucide-react';
import { UTTARAKHAND_DISTRICTS, UttarakhandDistrict } from '@/types/shared_cap';
import { useLanguage } from '@/context/LanguageContext';

interface SmsAndPushAlertBannerProps {
  defaultDistrict?: UttarakhandDistrict | 'ALL';
}

export function SmsAndPushAlertBanner({ defaultDistrict = 'Chamoli' }: SmsAndPushAlertBannerProps) {
  const { locale, translateDistrict } = useLanguage();
  const [phone, setPhone] = useState('');
  const [district, setDistrict] = useState<string>(
    defaultDistrict !== 'ALL' ? defaultDistrict : 'Chamoli'
  );
  const [smsDialect, setSmsDialect] = useState<string>(locale);
  const [subscribing, setSubscribing] = useState(false);
  const [totalSubscribers, setTotalSubscribers] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pushPermission, setPushPermission] = useState<string>('default');

  useEffect(() => {
    setSmsDialect(locale);
  }, [locale]);

  useEffect(() => {
    if (defaultDistrict !== 'ALL') {
      setDistrict(defaultDistrict);
    }
  }, [defaultDistrict]);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPushPermission(Notification.permission);
    }
    fetch('/api/v1/citizen/sms-subscribe', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (typeof data?.total_subscribers === 'number') {
          setTotalSubscribers(data.total_subscribers);
        }
      })
      .catch(() => {});
  }, []);

  const labels = (() => {
    if (locale === 'hi-IN') {
      return {
        heading: 'एसएमएस एवं पुश आपदा चेतावनी पंजीकरण (सभी 13 जिले)',
        sub: 'अपने जिले और स्थानीय बोली (हिंदी, गढ़वाली, कुमाऊँनी, जौनसारी) में निःशुल्क पूर्व चेतावनी पाएं। DPDP Act 2023 सुरक्षित।',
        subscribeBtn: 'एसएमएस अलर्ट सक्रिय करें',
        pushBtn: 'ब्राउज़र पुश अलर्ट चालू करें',
        pushActive: 'ब्राउज़र पुश सक्रिय',
        eraseBtn: 'मेरा नंबर हटाएं (DPDP)',
        registeredCount: 'पंजीकृत नागरिक',
      };
    }
    if (locale === 'gbm-IN') {
      return {
        heading: 'एसएमएस अर पुश आफत चेताउनी पंजीकरण (सब्बै 13 जिला)',
        sub: 'अफू जिला अर गढ़वळि / हिंदी बोली मा सीधी चेताउनी पावा। DPDP Act 2023 सुरक्षित।',
        subscribeBtn: 'एसएमएस अलर्ट लगवा',
        pushBtn: 'मोबाइल/ब्राउज़र पुश चालू करा',
        pushActive: 'पुश अलर्ट चालू च',
        eraseBtn: 'मेरु नंबर हटावा (DPDP)',
        registeredCount: 'जुड़्यां नागरिक',
      };
    }
    if (locale === 'kfy-IN') {
      return {
        heading: 'एसएमएस अर पुश आफत चेताउनी पंजीकरण (सब्बै 13 जिला)',
        sub: 'अफु जिला अर कुमाऊँनी / हिंदी बोली म सीधी चेताउनी पावा। DPDP Act 2023 सुरक्षित।',
        subscribeBtn: 'एसएमएस अलर्ट लगै दियो',
        pushBtn: 'ब्राउज़र पुश अलर्ट खोलो',
        pushActive: 'पुश अलर्ट चालु छ',
        eraseBtn: 'म्यार नंबर हटाओ (DPDP)',
        registeredCount: 'जुड़्या नागरिक',
      };
    }
    return {
      heading: 'Direct SMS & Browser Push Alert Registration (All 13 Uttarakhand Districts)',
      sub: 'Receive early warnings by SMS and OS push notifications in English, Hindi, Garhwali, Kumaoni, Jaunsari, or Sanskrit (DPDP Act 2023 encrypted).',
      subscribeBtn: 'Activate SMS Alerts',
      pushBtn: 'Enable Push Notifications',
      pushActive: 'Push Alerts Active',
      eraseBtn: 'Erase My Number (DPDP)',
      registeredCount: 'Registered Subscribers',
    };
  })();

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubscribing(true);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/v1/citizen/sms-subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone,
          district,
          locale: smsDialect,
          web_push_enabled: pushPermission === 'granted',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || 'Subscription failed');
      }
      if (typeof data.total_subscribers === 'number') {
        setTotalSubscribers(data.total_subscribers);
      }
      setStatusMessage({
        type: 'ok',
        text: `Registered ${data.masked_phone || 'phone'} for ${district} (${data.locale}). DPDP encrypted & erasable anytime.`,
      });
    } catch (err: any) {
      setStatusMessage({ type: 'err', text: err?.message || 'Unable to register right now.' });
    } finally {
      setSubscribing(false);
    }
  };

  const handleErasePhone = async () => {
    if (!phone.trim()) {
      setStatusMessage({ type: 'err', text: 'Enter your registered phone number to erase it.' });
      return;
    }
    try {
      const res = await fetch(`/api/v1/citizen/sms-subscribe?phone=${encodeURIComponent(phone.trim())}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (typeof data.total_subscribers === 'number') {
        setTotalSubscribers(data.total_subscribers);
      }
      setStatusMessage({
        type: 'ok',
        text: data.erased
          ? 'Your number was permanently erased per DPDP Act 2023.'
          : 'No matching subscriber record found.',
      });
      if (data.erased) setPhone('');
    } catch {
      setStatusMessage({ type: 'err', text: 'Erasure request failed.' });
    }
  };

  const handleEnablePush = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setStatusMessage({ type: 'err', text: 'Web notifications are not supported by this browser.' });
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setPushPermission(perm);
      if (perm !== 'granted') {
        setStatusMessage({ type: 'err', text: 'Notification permission was denied in browser settings.' });
        return;
      }

      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        await reg.showNotification(`USDMA UKIS Push Armed — ${district}`, {
          body: 'You will receive priority GLOF, Cloudburst & Landslide browser push alerts for Uttarakhand.',
          icon: '/icon.svg',
          badge: '/icon.svg',
          tag: 'ukis-push-armed',
        });
      } else {
        new Notification(`USDMA UKIS Push Armed — ${district}`, {
          body: 'Browser disaster notifications are enabled.',
        });
      }
      setStatusMessage({
        type: 'ok',
        text: `Browser push notifications enabled for ${district} via UKIS Service Worker.`,
      });
    } catch (err: any) {
      setStatusMessage({ type: 'err', text: err?.message || 'Push permission failed.' });
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-blue-700" />
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">{labels.heading}</h2>
          </div>
          <p className="text-xs text-slate-600">{labels.sub}</p>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono">
          <span className="px-2.5 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
            {labels.registeredCount}: {totalSubscribers}
          </span>
        </div>
      </div>

      <form onSubmit={handleSubscribe} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
        <input
          type="tel"
          required
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="+91 98XXXXXXXX"
          className="sm:col-span-3 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none"
        />

        <select
          value={district}
          onChange={(e) => setDistrict(e.target.value)}
          className="sm:col-span-3 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none"
          aria-label="Select Uttarakhand district for alerts"
        >
          {UTTARAKHAND_DISTRICTS.map((d) => (
            <option key={d} value={d}>
              {translateDistrict(d)}
            </option>
          ))}
        </select>

        <select
          value={smsDialect}
          onChange={(e) => setSmsDialect(e.target.value)}
          className="sm:col-span-2 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none"
          aria-label="Select alert SMS language"
        >
          <option value="hi-IN">हिन्दी (Hindi)</option>
          <option value="gbm-IN">गढ़वाली (Garhwali)</option>
          <option value="kfy-IN">कुमाऊँनी (Kumaoni)</option>
          <option value="jau">जौनसारी (Jaunsari)</option>
          <option value="sa">संस्कृतम् (Sanskrit)</option>
          <option value="en-IN">English</option>
        </select>

        <button
          type="submit"
          disabled={subscribing}
          className="sm:col-span-2 py-2 px-3 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold transition shadow-xs disabled:opacity-50"
        >
          {subscribing ? '...' : labels.subscribeBtn}
        </button>

        <button
          type="button"
          onClick={handleEnablePush}
          className={`sm:col-span-2 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 border transition ${
            pushPermission === 'granted'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
              : 'bg-amber-50 hover:bg-amber-100 text-amber-950 border-amber-300'
          }`}
        >
          {pushPermission === 'granted' ? (
            <BellRing className="w-3.5 h-3.5 text-emerald-700" />
          ) : (
            <Bell className="w-3.5 h-3.5 text-amber-700" />
          )}
          <span className="truncate">
            {pushPermission === 'granted' ? labels.pushActive : labels.pushBtn}
          </span>
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        {statusMessage ? (
          <span
            className={`font-semibold flex items-center gap-1.5 ${
              statusMessage.type === 'ok' ? 'text-emerald-800' : 'text-red-700'
            }`}
          >
            {statusMessage.type === 'ok' && <CheckCircle2 className="w-3.5 h-3.5" />}
            {statusMessage.text}
          </span>
        ) : (
          <span className="text-slate-500">
            Carrier SMS uses Fast2SMS/Twilio when provisioned + native Android/iOS SMS &amp; Service Worker Push.
          </span>
        )}

        <button
          type="button"
          onClick={handleErasePhone}
          className="text-slate-500 hover:text-red-700 font-semibold flex items-center gap-1 transition-colors"
        >
          <Trash2 className="w-3 h-3" />
          <span>{labels.eraseBtn}</span>
        </button>
      </div>
    </section>
  );
}
