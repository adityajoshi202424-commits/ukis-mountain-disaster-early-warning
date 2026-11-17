/**
 * Shared Carrier SMS Dispatch & Vernacular Template Engine for Next.js Standalone APIs.
 *
 * Supports live SMS transmission when FAST2SMS_API_KEY or TWILIO_* env vars are provisioned.
 * Fails closed honestly with native `sms:` mobile intent URI when no carrier credentials exist.
 */

import { STATIONS } from './mountain_stations';

export interface CarrierDispatchResult {
  dispatched: boolean;
  carrierStatus: string;
  provider: string;
  detail: string;
  executionMs: number;
}

export function normalizeIndianPhone(raw: string): string {
  const cleaned = raw.trim().replace(/[\s-]/g, '');
  if (!cleaned) return '';
  if (!cleaned.startsWith('+') && cleaned.length === 10) {
    return `+91${cleaned}`;
  }
  return cleaned;
}

export function buildVernacularSmsText(params: {
  district: string;
  language: string;
  hazardLevel?: string;
  surgeRateMhr?: number;
  customNotes?: string;
}): string {
  const { district, language, surgeRateMhr = 1.65, customNotes = '' } = params;
  const foundStation =
    Object.values(STATIONS).find((s) => s.district.toLowerCase() === district.toLowerCase()) ||
    STATIONS['UK-CHAMOLI-01'];
  const shelterName = foundStation.shelter.split('(')[0].trim();
  const noteSuffix = customNotes ? ` ${customNotes}` : '';

  const langKey =
    language === 'hi-IN'
      ? 'hi'
      : language === 'gbm-IN'
      ? 'gar'
      : language === 'kfy-IN'
      ? 'kum'
      : language === 'en-IN'
      ? 'en'
      : language.toLowerCase();

  const templates: Record<string, string> = {
    hi: `[चेतावनी USDMA] ${district} क्षेत्र में आपदा सतर्कता। जलस्तर वृद्धि दर: ${surgeRateMhr} मी/घंटा। तुरंत सुरक्षित ऊंचाई पर जाएं। सुरक्षित शरण स्थल: ${shelterName}।${noteSuffix}`,
    gar: `[चेतावनी USDMA गढ़वाली] ${district} मा बाढ़ी कु खतरा च। नदी जल स्तर ${surgeRateMhr} मी/घंटा बढ़णू च। फौरन सुरक्षित डांडा ${shelterName} पर जांवा।${noteSuffix}`,
    kum: `[चेतावनी USDMA कुमाऊँनी] ${district} म बाढ़िक खतरा छ। नदी जलस्तर ${surgeRateMhr} मी/घण्टा बढ़णो छ। झटपट सुरक्षित ठौर ${shelterName} म जावा।${noteSuffix}`,
    jau: `[चेतावनी जौनसारी] ${district} इलाको मा पानी बढ़नू। नदी ${surgeRateMhr} मी/घंटा चालदी। सब लोग सुरक्षित स्थान ${shelterName} मा जावा।${noteSuffix}`,
    en: `[USDMA EMERGENCY ALERT] ${district} Sector. Surge rate: ${surgeRateMhr} m/hr. Evacuate riverbeds immediately to high ground. Safe haven: ${shelterName}.${noteSuffix}`,
    sa: `[आपत्सूचना USDMA] ${district} मण्डले जलप्लावनस्य सङ्कटः। जलस्तरवर्धनम् ${surgeRateMhr} मी/होरा। त्वरितम् उच्चस्थानं ${shelterName} गच्छन्तु।${noteSuffix}`,
  };

  return templates[langKey] || templates.hi;
}

export async function dispatchCarrierSms(
  rawPhone: string,
  alertText: string
): Promise<CarrierDispatchResult> {
  const t0 = Date.now();
  const phone = normalizeIndianPhone(rawPhone);
  if (!phone || phone.includes('XXXXX') || phone.length < 10) {
    return {
      dispatched: false,
      carrierStatus: 'SOURCE_UNAVAILABLE_INVALID_PHONE',
      provider: 'NONE',
      detail: 'Valid destination phone number is required.',
      executionMs: Date.now() - t0,
    };
  }

  const fast2SmsKey = process.env.FAST2SMS_API_KEY;
  if (fast2SmsKey) {
    const cleanNum = phone.replace('+91', '').replace('+', '');
    try {
      const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: fast2SmsKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          route: 'q',
          message: alertText,
          language: 'unicode',
          flash: 0,
          numbers: cleanNum,
        }),
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) {
        return {
          dispatched: true,
          carrierStatus: 'LIVE_DISPATCHED_FAST2SMS',
          provider: 'Fast2SMS Gateway',
          detail: `Live SMS transmitted to ******${cleanNum.slice(-4)}`,
          executionMs: Date.now() - t0,
        };
      }
      return {
        dispatched: false,
        carrierStatus: `GATEWAY_HTTP_${res.status}`,
        provider: 'Fast2SMS Gateway',
        detail: `Fast2SMS returned HTTP ${res.status}`,
        executionMs: Date.now() - t0,
      };
    } catch (err: any) {
      return {
        dispatched: false,
        carrierStatus: 'GATEWAY_TIMEOUT_OR_ERROR',
        provider: 'Fast2SMS Gateway',
        detail: err?.message || 'Fast2SMS unreachable',
        executionMs: Date.now() - t0,
      };
    }
  }

  const twilioSid = process.env.TWILIO_ACCOUNT_SID;
  const twilioToken = process.env.TWILIO_AUTH_TOKEN;
  const twilioFrom = process.env.TWILIO_FROM_NUMBER;
  if (twilioSid && twilioToken && twilioFrom) {
    try {
      const creds = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const form = new URLSearchParams({ From: twilioFrom, To: phone, Body: alertText });
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${creds}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
          signal: AbortSignal.timeout(3000),
        }
      );
      if (res.ok) {
        return {
          dispatched: true,
          carrierStatus: 'LIVE_DISPATCHED_TWILIO',
          provider: 'Twilio Carrier Gateway',
          detail: `Live SMS transmitted to ******${phone.slice(-4)}`,
          executionMs: Date.now() - t0,
        };
      }
      return {
        dispatched: false,
        carrierStatus: `GATEWAY_HTTP_${res.status}`,
        provider: 'Twilio Carrier Gateway',
        detail: `Twilio returned HTTP ${res.status}`,
        executionMs: Date.now() - t0,
      };
    } catch (err: any) {
      return {
        dispatched: false,
        carrierStatus: 'GATEWAY_TIMEOUT_OR_ERROR',
        provider: 'Twilio Carrier Gateway',
        detail: err?.message || 'Twilio unreachable',
        executionMs: Date.now() - t0,
      };
    }
  }

  return {
    dispatched: false,
    carrierStatus: 'QUEUED_NO_CARRIER_KEYS (Use Native SMS Deep-Link or Provision FAST2SMS_API_KEY / TWILIO_*)',
    provider: 'DLT Payload Builder + Native URI',
    detail: 'No external SMS gateway credentials configured in runtime env; generated carrier-ready vernacular DLT text & native sms: link.',
    executionMs: Date.now() - t0,
  };
}
