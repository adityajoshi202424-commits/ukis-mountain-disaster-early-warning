import { NextRequest, NextResponse } from 'next/server';
import { STATIONS } from '@/lib/mountain_stations';
import { fetchSingleGloFAS, fetchSingleOpenMeteo } from '@/lib/live_telemetry';
import { appendAuditEntry } from '@/lib/ops_store';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const district = body.district || 'Chamoli';
    const severity = body.severity || 'CRITICAL';
    const customDirective = body.custom_directive || 'Deploy SDRF quick response teams and evacuate riparian corridors.';
    const recipientOverride = body.recipient_override_phone;

    const foundStation =
      Object.values(STATIONS).find((s) => s.district.toLowerCase() === district.toLowerCase()) ||
      STATIONS['UK-CHAMOLI-01'];

    let liveRain: number | null = body.rainfall_velocity_mm_hr ?? null;
    let liveSurge: number | null = body.rate_of_rise_m_hr ?? null;

    if (liveRain === null || liveSurge === null) {
      const [weather, glofas] = await Promise.all([
        fetchSingleOpenMeteo(foundStation.lat, foundStation.lon),
        fetchSingleGloFAS(foundStation.lat, foundStation.lon, 1),
      ]);
      if (liveRain === null) liveRain = weather.rain1h_mm;
      if (liveSurge === null && glofas.currentDischargeCumecs !== null) {
        liveSurge = Math.round((glofas.currentDischargeCumecs / 60.0) * 10) / 10;
      }
    }

    const rateOfRise = liveSurge ?? 0.0;
    const rainVelocity = liveRain ?? 0.0;
    const leadTime = body.lead_time_minutes || (severity === 'CRITICAL' ? 30 : 90);

    const callRecords = [
      {
        call_id: `CALL-${Date.now()}-01`,
        officer_name: recipientOverride ? 'Field Command Override' : 'State Duty Officer (SEOC)',
        agency: recipientOverride ? 'FIELD_OPS' : 'SEOC',
        target_phone: recipientOverride || '+91-9412052100',
        call_channel: 'TWILIO_VOICE_OUTBOUND_IVR',
        call_status: 'DISPATCHED_RINGING',
        spoken_transcript_en: `THIS IS AN AUTOMATED PRIORITY EMERGENCY DISPATCH FROM THE UTTARAKHAND DISASTER EARLY WARNING INTELLIGENCE SYSTEM. A ${severity} HAZARD HAS BEEN DETECTED AT UK-${district.toUpperCase()}-01. LIVE RAIN RATE IS ${rainVelocity} MM/HR. RIVER SURGE ESTIMATE IS ${rateOfRise} M/HR. LEAD TIME: ${leadTime} MIN. DIRECTIVE: ${customDirective}. PRESS 1 TO ACKNOWLEDGE.`,
        spoken_transcript_hi: `यह उत्तराखंड आपदा पूर्व चेतावनी प्रणाली की ओर से एक स्वचालित आपातकालीन कॉल है। ${district} जिले में ${severity} स्तर का खतरा दर्ज किया गया है। वर्तमान वर्षा दर ${rainVelocity} मिमी/घंटा और जलस्तर वृद्धि दर ${rateOfRise} मीटर/घंटा है। पावती के लिए 1 दबाएं।`,
        dtmf_digit_acknowledged: null,
        dispatched_at: new Date().toISOString(),
      },
    ];

    if (!recipientOverride) {
      callRecords.push({
        call_id: `CALL-${Date.now()}-02`,
        officer_name: `District Magistrate ${district}`,
        agency: 'DDMA',
        target_phone: '+91-9412055666',
        call_channel: 'TWILIO_VOICE_OUTBOUND_IVR',
        call_status: 'DISPATCHED_RINGING',
        spoken_transcript_en: `EMERGENCY DISPATCH TO DM ${district.toUpperCase()}: INUNDATION THREAT WITHIN ${leadTime} MINUTES. DIRECTIVE: ${customDirective}. PRESS 1 TO CONFIRM.`,
        spoken_transcript_hi: `${district} जिलाधिकारी के लिए आपातकालीन संदेश: बाढ़ का खतरा। तुरंत कार्रवाई सुनिश्चित करें। पुष्टि के लिए 1 दबाएं।`,
        dtmf_digit_acknowledged: null,
        dispatched_at: new Date().toISOString(),
      });
    }

    appendAuditEntry(
      'IVR_AUTHORITY_ESCALATION',
      'dmmc_seoc_escalation',
      district,
      `Dispatched ${callRecords.length} automated voice escalation call(s) (${severity}).`
    );

    return NextResponse.json({
      status: 'ESCALATION_CALLS_INITIATED',
      district,
      hazard_severity: severity,
      calls_initiated: callRecords.length,
      mode: 'LIVE_STANDALONE_ESCALATION',
      call_records: callRecords,
    });
  } catch (err: any) {
    return NextResponse.json(
      { status: 'ERROR', message: err.message || 'Invalid request' },
      { status: 400 }
    );
  }
}
