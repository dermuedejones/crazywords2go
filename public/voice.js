const seconds = 5;
const rate = 16000;
const maxFileSize = 5 * 1024 * 1024;
let current;

// Decode the browser's native recording format locally, resampling to 16 kHz.
// Only a bounded, single-channel PCM WAV is ever sent to the server.
async function wavData(blob) {
  const context = new OfflineAudioContext(1, 1, rate);
  const buffer = await context.decodeAudioData(await blob.arrayBuffer());
  const samples = buffer.getChannelData(0).subarray(0, seconds * rate);
  if (!samples.length) throw new Error("Empty recording");

  const data = new DataView(new ArrayBuffer(44 + samples.length * 2));
  function tag(index, text) {
    for (let i = 0; i < text.length; i++)
      data.setUint8(index + i, text.charCodeAt(i));
  }
  tag(0, "RIFF");
  data.setUint32(4, data.byteLength - 8, true);
  tag(8, "WAVEfmt ");
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, rate, true);
  data.setUint32(28, rate * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  tag(36, "data");
  data.setUint32(40, samples.length * 2, true);
  samples.forEach((value, i) => {
    const pcm = Math.round(Math.max(-1, Math.min(1, value)) * 32767);
    data.setInt16(44 + i * 2, pcm, true);
  });
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(new Blob([data], { type: "audio/wav" }));
  });
}

function release(stream) {
  stream?.getTracks().forEach((track) => track.stop());
}

function cancelCapture(session) {
  session.picker?.remove();
  session.picker = null;
  const capture = session.capture;
  if (!capture) return;
  session.capture = null;
  clearTimeout(capture.timer);
  if (capture.recorder?.state === "recording") capture.recorder.stop();
  release(capture.stream);
}

function pickAudio(session, record) {
  // Keep the picker outside <main>. Another player's submission redraws the
  // whole game while the OS recorder or file picker may still be open.
  session.picker?.remove();
  const input = document.createElement("input");
  session.picker = input;
  input.type = "file";
  input.hidden = true;
  input.accept = record
    ? "audio/*"
    : "audio/*,.wav,.mp3,.m4a,.aac,.ogg,.webm,.3gp,.amr";
  if (record) input.setAttribute("capture", "");
  function closePicker() {
    input.remove();
    if (session.picker === input) session.picker = null;
  }
  input.oncancel = closePicker;
  input.onchange = async () => {
    if (session !== current || session.picker !== input) return;
    const file = input.files[0];
    closePicker();
    if (!file) return;
    if (!file.size || file.size > maxFileSize) {
      session.error =
        "Die Datei ist leer oder größer als 5 MB. Wähle eine kurze Aufnahme.";
      draw();
      return;
    }
    const capture = { importing: true };
    session.capture = capture;
    session.error = "";
    draw();
    try {
      const clip = await wavData(file);
      if (session.capture !== capture) return;
      session.clip = clip;
    } catch {
      if (session.capture !== capture) return;
      session.error =
        "Diese Aufnahme lässt sich nicht öffnen. Versuche eine WAV- oder MP3-Datei.";
    }
    session.capture = null;
    draw();
  };
  document.body.append(input);
  input.click();
}

async function start(session) {
  const capture = {};
  session.capture = capture;
  session.error = "";
  draw();
  function fail() {
    if (session.capture !== capture) return;
    cancelCapture(session);
    session.error =
      "Aufnahme fehlgeschlagen. Prüfe die Mikrofonfreigabe oder spiele ohne Ton weiter.";
    draw();
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1 },
    });
    // Permission may arrive after canceling, navigating away or changing phases.
    if (session.capture !== capture) return release(stream);
    capture.stream = stream;
    const recorder = new MediaRecorder(stream);
    capture.recorder = recorder;
    const chunks = [];
    recorder.ondataavailable = (event) => chunks.push(event.data);
    recorder.onerror = fail;
    recorder.onstop = async () => {
      clearTimeout(capture.timer);
      release(stream);
      if (session.capture !== capture) return;
      draw();
      try {
        const clip = await wavData(
          new Blob(chunks, { type: recorder.mimeType }),
        );
        if (session.capture !== capture) return;
        session.capture = null;
        session.clip = clip;
        draw();
      } catch {
        fail();
      }
    };
    recorder.start();
    capture.timer = setTimeout(() => stop(capture), seconds * 1000);
    draw();
  } catch {
    fail();
  }
}

function stop(capture) {
  if (capture.recorder.state !== "recording") return;
  capture.recorder.stop();
  release(capture.stream);
  draw();
}

function clearAudio(session) {
  session.audio?.pause();
  session.audio = null;
  session.clip = undefined;
  session.error = "";
}

function play(session) {
  if (session.audio) {
    session.audio.pause();
    session.audio = null;
  } else {
    // Stay independent of the DOM so polling and new guesses don't interrupt playback.
    const audio = new Audio(session.clip);
    session.audio = audio;
    session.error = "";
    function finish(error) {
      if (session.audio !== audio) return;
      session.audio = null;
      session.error = error;
      draw();
    }
    audio.onended = () => finish("");
    audio
      .play()
      .catch(() =>
        finish("Wiedergabe fehlgeschlagen. Bitte erneut versuchen."),
      );
  }
  draw();
}

function draw() {
  const box = document.getElementById("voice");
  const session = current;
  if (!box || !session) return;
  const { capture, clip, mode, audio, error } = session;
  const submit = document.querySelector('[data-action="word"]');
  if (submit) submit.disabled = !!capture;
  const focused = box.contains(document.activeElement);
  box.replaceChildren();
  function button(label, action, style = "") {
    const b = document.createElement("button");
    b.type = "button";
    b.className = style;
    b.textContent = label;
    b.onclick = (event) => {
      event.stopPropagation();
      if (session === current) action();
    };
    box.append(b);
  }
  let note;
  if (clip) {
    const label = mode === "record" ? "Anhören" : "Aussprache anhören";
    button(audio ? "Wiedergabe stoppen" : label, () => play(session), "listen");
    if (mode === "record") {
      button("Löschen", () => {
        clearAudio(session);
        draw();
      });
      note = "Beim Abgeben sendest du diesen Ausschnitt mit (max. 5 s).";
    }
  } else if (mode === "record") {
    if (!window.OfflineAudioContext) {
      note = "Dieser Browser unterstützt keine Sprachaufnahme.";
    } else if (!capture) {
      const direct =
        window.isSecureContext &&
        navigator.mediaDevices?.getUserMedia &&
        window.MediaRecorder;
      button(
        "Aussprache aufnehmen · 5 s",
        () => (direct ? start(session) : pickAudio(session, true)),
        "mic",
      );
      if (!direct || error)
        button("Audiodatei wählen", () => pickAudio(session, false));
      note = direct
        ? "Optional für die Auflösung. Nimm dich außer Hörweite der anderen auf."
        : "Kein Rekorder? Nutze die Sprachmemo-App und wähle die Datei. Nur die ersten 5 Sekunden werden übernommen (max. 5 MB).";
    } else if (capture.recorder?.state === "recording") {
      button("Aufnahme stoppen", () => stop(capture), "recording");
      note = "Sprich jetzt. Nach fünf Sekunden endet die Aufnahme.";
    } else {
      note =
        capture.recorder || capture.importing
          ? "Aufnahme wird verarbeitet …"
          : "Bitte erlaube den Mikrofonzugriff.";
      button("Abbrechen", () => {
        cancelCapture(session);
        draw();
      });
    }
  }
  if (error || note) {
    const hint = document.createElement("small");
    hint.setAttribute("role", "status");
    hint.textContent = error || note;
    box.append(hint);
  }
  if (focused) box.querySelector("button")?.focus({ preventScroll: true });
}

export function mountVoice(mode, key, src) {
  if (current && (mode !== current.mode || key !== current.key)) {
    cancelCapture(current);
    clearAudio(current);
    current = undefined;
  }
  if (!mode) return;
  current ??= { mode, key };
  if (mode === "play" && src) current.clip = src;
  draw();
}

export function getClip() {
  return current?.mode === "record" ? current.clip : undefined;
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden && current?.capture && !current.capture.importing) {
    cancelCapture(current);
    draw();
  }
});
window.addEventListener("pagehide", (event) => {
  if (!event.persisted) return mountVoice();
  // The back/forward cache also restores the existing controls and listeners.
  if (current) {
    cancelCapture(current);
    current.audio?.pause();
    current.audio = null;
    draw();
  }
});
