// Background alert: 30s Web Audio hardware timeline scheduling + Push Notification + Vibration
let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let alertTimeout: ReturnType<typeof setTimeout> | null = null;

export function unlockAlertSound() {
  try {
    if (!ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
  } catch {
    /* unsupported */
  }
}

export type TripAlertInfo = {
  id?: string;
  fare?: number;
  pickup?: string;
  drop?: string;
  category?: string;
};

export function startRideAlert(seconds = 30, trip?: TripAlertInfo) {
  unlockAlertSound();
  stopRideAlert();

  // 1. फ़ोन पर सिस्टम नोटिफिकेशन दिखाएँ (ऐप बैकग्राउंड में होने पर भी पॉप-अप होगा)
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      const title = trip?.fare ? `🚨 ₹${trip.fare} की नयी सवारी!` : '🚨 नयी सवारी अनुरोध!';
      const body = trip?.pickup && trip?.drop
        ? `${trip.pickup} ➔ ${trip.drop}`
        : 'सवारी अनुरोध आया है। स्वीकार करने के लिए ऐप खोलें!';
      
      const notif = new Notification(title, {
        body,
        icon: '/favicon.ico',
        tag: 'tuktuki-trip-' + (trip?.id || 'alert'),
        requireInteraction: true,
      });

      notif.onclick = () => {
        window.focus();
        notif.close();
      };
    } catch {
      /* ignore notification error */
    }
  }

  // 2. 30 सेकंड वाइब्रेशन
  try {
    navigator.vibrate?.([400, 250, 400, 250, 400, 250, 400]);
  } catch {
    /* ignore vibration */
  }

  // 3. Web Audio हार्डवेयर शेड्यूलिंग (ऐप बैकग्राउंड या स्क्रीन बंद होने पर भी 30s तक लगातार बजेगा)
  if (!ctx) return;

  masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.7, ctx.currentTime);
  masterGain.connect(ctx.destination);

  const startTime = ctx.currentTime;
  const pulseInterval = 1.0; // हर 1 सेकंड में एक तेज़ बीप
  const count = Math.floor(seconds / pulseInterval);

  for (let i = 0; i < count; i++) {
    const pulseStart = startTime + i * pulseInterval;
    const osc = ctx.createOscillator();
    const pulseGain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(950, pulseStart); // तीखी स्पष्ट अलर्ट फ्रीक्वेंसी
    osc.frequency.exponentialRampToValueAtTime(750, pulseStart + 0.35);

    pulseGain.gain.setValueAtTime(0.6, pulseStart);
    pulseGain.gain.exponentialRampToValueAtTime(0.01, pulseStart + 0.38);

    osc.connect(pulseGain);
    pulseGain.connect(masterGain);

    osc.start(pulseStart);
    osc.stop(pulseStart + 0.4);
  }

  // 30 सेकंड बाद अपने-आप बंद
  alertTimeout = setTimeout(() => {
    stopRideAlert();
  }, seconds * 1000);
}

export function stopRideAlert() {
  if (alertTimeout) {
    clearTimeout(alertTimeout);
    alertTimeout = null;
  }
  if (masterGain && ctx) {
    try {
      masterGain.gain.setValueAtTime(0, ctx.currentTime);
      masterGain.disconnect();
    } catch {
      /* ignore */
    }
    masterGain = null;
  }
  try {
    navigator.vibrate?.(0);
  } catch {
    /* ignore */
  }
}
