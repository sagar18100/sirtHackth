import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { askYourSiriAudio, askYourSiriVoice } from '../api/client.js';

const VAD_RMS_THRESHOLD = 0.022;
const VAD_SILENCE_MS = 1350;
const VAD_MAX_TURN_MS = 22000;

function pickVoiceForLang(langCode) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (langCode === 'hi') {
    return (
      voices.find((v) => v.lang.toLowerCase().startsWith('hi-in')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('hi')) ||
      null
    );
  }
  return (
    voices.find((v) => v.lang.toLowerCase().startsWith('en-in')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en')) ||
    null
  );
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

export default function YourSiriPopup({ activeScheme, schemes = [], onOpenScheme }) {
  const { t, i18n } = useTranslation();

  const [isOpen, setIsOpen] = useState(false);
  const [voiceLang, setVoiceLang] = useState(() => (i18n.language === 'hi' ? 'hi' : 'en'));
  const [conversationActive, setConversationActive] = useState(false);
  const [phase, setPhase] = useState('idle'); // idle | listening | thinking | speaking
  const [hearingVoiceNow, setHearingVoiceNow] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [turns, setTurns] = useState([]);
  const [replyData, setReplyData] = useState(null);
  const [errorText, setErrorText] = useState('');

  const conversationActiveRef = useRef(false);
  const voiceLangRef = useRef(voiceLang);
  const activeSchemeRef = useRef(activeScheme);
  const historyRef = useRef([]);

  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const vadTimerRef = useRef(null);
  const speechWatchdogRef = useRef(null);
  const audioChunksRef = useRef([]);
  const speechDetectedRef = useRef(false);
  const recognitionRef = useRef(null);

  const canMediaRecord =
    typeof window !== 'undefined' &&
    Boolean(navigator?.mediaDevices?.getUserMedia) &&
    typeof window.MediaRecorder !== 'undefined';

  const SpeechRecognitionCtor =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition || null
      : null;

  const voiceSupported = canMediaRecord || Boolean(SpeechRecognitionCtor);
  const isFileProtocol = typeof window !== 'undefined' && window.location.protocol === 'file:';

  useEffect(() => {
    const lang = i18n.language === 'hi' ? 'hi' : 'en';
    setVoiceLang(lang);
    voiceLangRef.current = lang;
  }, [i18n.language]);

  useEffect(() => {
    voiceLangRef.current = voiceLang;
  }, [voiceLang]);

  useEffect(() => {
    activeSchemeRef.current = activeScheme;
  }, [activeScheme]);

  const cleanupListeningResources = () => {
    if (vadTimerRef.current) {
      clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        audioCtxRef.current.close();
      } catch {
        // ignore
      }
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setMicLevel(0);
    setHearingVoiceNow(false);
  };

  const stopAllVoiceActivity = () => {
    conversationActiveRef.current = false;
    setConversationActive(false);

    if (speechWatchdogRef.current) {
      clearTimeout(speechWatchdogRef.current);
      speechWatchdogRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    cleanupListeningResources();

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPhase('idle');
  };

  useEffect(() => {
    return () => {
      stopAllVoiceActivity();
    };
  }, []);

  const appendTurnPair = (userText, assistantText) => {
    const next = [
      ...historyRef.current,
      ...(userText ? [{ role: 'user', text: userText }] : []),
      { role: 'assistant', text: assistantText },
    ].slice(-8);
    historyRef.current = next;
    setTurns(next);
  };

  const scheduleNextListeningTurn = () => {
    if (!conversationActiveRef.current) {
      setPhase('idle');
      return;
    }
    setTimeout(() => {
      if (conversationActiveRef.current) {
        beginListeningTurn();
      }
    }, 280);
  };

  const speakText = (text, lang, autoContinue = true) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) {
      if (autoContinue) scheduleNextListeningTurn();
      else setPhase('idle');
      return;
    }

    window.speechSynthesis.cancel();
    if (speechWatchdogRef.current) {
      clearTimeout(speechWatchdogRef.current);
      speechWatchdogRef.current = null;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    const selectedVoice = pickVoiceForLang(lang);
    if (selectedVoice) utterance.voice = selectedVoice;
    utterance.rate = 1;

    let finished = false;
    const handleDone = () => {
      if (finished) return;
      finished = true;
      if (speechWatchdogRef.current) {
        clearTimeout(speechWatchdogRef.current);
        speechWatchdogRef.current = null;
      }
      if (autoContinue) {
        scheduleNextListeningTurn();
      } else {
        setPhase('idle');
      }
    };

    utterance.onstart = () => setPhase('speaking');
    utterance.onend = handleDone;
    utterance.onerror = handleDone;

    // Watchdog in case Chrome pauses long SpeechSynthesis utterances without firing onend
    const estimatedMs = Math.max(6000, Math.min(25000, text.length * 95));
    speechWatchdogRef.current = setTimeout(handleDone, estimatedMs);

    setPhase('speaking');
    window.speechSynthesis.speak(utterance);
  };

  const startSpeechRecognitionFallback = () => {
    if (!SpeechRecognitionCtor) {
      stopAllVoiceActivity();
      setErrorText(t('yourSiri.unsupported'));
      return;
    }

    const recognition = new SpeechRecognitionCtor();
    recognitionRef.current = recognition;
    recognition.lang = voiceLangRef.current === 'hi' ? 'hi-IN' : 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    let gotResult = false;
    recognition.onstart = () => setPhase('listening');
    recognition.onresult = async (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim() || '';
      if (!transcript || !conversationActiveRef.current) return;
      gotResult = true;
      setPhase('thinking');
      try {
        const res = await askYourSiriVoice(
          transcript,
          voiceLangRef.current,
          activeSchemeRef.current?.slug || null,
          historyRef.current
        );
        appendTurnPair(transcript, res.replyText);
        setReplyData(res);
        speakText(res.replyText, res.replyLang || voiceLangRef.current, true);
      } catch (err) {
        setErrorText(err.message || 'Voice request failed.');
        stopAllVoiceActivity();
      }
    };
    recognition.onerror = (event) => {
      if (!conversationActiveRef.current) return;
      if (event.error === 'no-speech') {
        scheduleNextListeningTurn();
      } else {
        setErrorText(t('yourSiri.micError', { code: event.error || 'unknown' }));
        stopAllVoiceActivity();
      }
    };
    recognition.onend = () => {
      if (!gotResult && conversationActiveRef.current) {
        scheduleNextListeningTurn();
      }
    };
    recognition.start();
  };

  const beginListeningTurn = async () => {
    if (!conversationActiveRef.current) return;

    if (!canMediaRecord) {
      startSpeechRecognitionFallback();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!conversationActiveRef.current) {
        stream.getTracks().forEach((tr) => tr.stop());
        return;
      }

      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      speechDetectedRef.current = false;

      const mimeCandidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/mp4',
      ];
      const chosenMime =
        mimeCandidates.find(
          (m) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(m)
        ) || '';

      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const hadSpeech = speechDetectedRef.current;
        cleanupListeningResources();

        if (!conversationActiveRef.current) {
          setPhase('idle');
          return;
        }

        const blobType = recorder.mimeType || chosenMime || 'audio/webm';
        const audioBlob = new Blob(audioChunksRef.current, { type: blobType });

        // If pure silence, seamlessly listen again instead of showing an error
        if (!hadSpeech || audioBlob.size < 450) {
          scheduleNextListeningTurn();
          return;
        }

        setPhase('thinking');
        try {
          const base64 = await blobToBase64(audioBlob);
          const res = await askYourSiriAudio(
            base64,
            blobType,
            voiceLangRef.current,
            activeSchemeRef.current?.slug || null,
            historyRef.current
          );

          if (!conversationActiveRef.current) {
            setPhase('idle');
            return;
          }

          if (!res.heardTranscript) {
            // Unintelligible/empty audio -> keep two-way loop listening cleanly
            scheduleNextListeningTurn();
            return;
          }

          appendTurnPair(res.heardTranscript, res.replyText);
          setReplyData(res);
          speakText(res.replyText, res.replyLang || voiceLangRef.current, true);
        } catch (err) {
          setErrorText(err.message || 'Voice request failed.');
          stopAllVoiceActivity();
        }
      };

      // Set up real-time Voice Activity Detection (VAD) so user doesn't have to tap stop
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const audioCtx = new AudioCtx();
        audioCtxRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 1024;
        source.connect(analyser);

        const dataArray = new Float32Array(analyser.fftSize);
        let speechFrames = 0;
        let lastSpeechAt = Date.now();
        const turnStartedAt = Date.now();

        vadTimerRef.current = setInterval(() => {
          if (!conversationActiveRef.current || recorder.state !== 'recording') return;

          analyser.getFloatTimeDomainData(dataArray);
          let sumSq = 0;
          for (let i = 0; i < dataArray.length; i++) {
            sumSq += dataArray[i] * dataArray[i];
          }
          const rms = Math.sqrt(sumSq / dataArray.length);
          const scaledLevel = Math.min(100, Math.round(rms * 650));
          setMicLevel(scaledLevel);

          const now = Date.now();
          if (rms > VAD_RMS_THRESHOLD) {
            speechFrames += 1;
            lastSpeechAt = now;
            if (speechFrames >= 2) {
              speechDetectedRef.current = true;
              setHearingVoiceNow(true);
            }
          }

          if (speechDetectedRef.current && now - lastSpeechAt >= VAD_SILENCE_MS) {
            recorder.stop();
          } else if (now - turnStartedAt >= VAD_MAX_TURN_MS) {
            recorder.stop();
          }
        }, 80);
      }

      recorder.start();
      setPhase('listening');
    } catch (err) {
      cleanupListeningResources();
      if (SpeechRecognitionCtor) {
        startSpeechRecognitionFallback();
      } else {
        setErrorText(t('yourSiri.micError', { code: err?.name || err?.message || 'not-allowed' }));
        stopAllVoiceActivity();
      }
    }
  };

  const handleOrbClick = () => {
    if (!voiceSupported) return;

    if (!conversationActiveRef.current) {
      setErrorText('');
      conversationActiveRef.current = true;
      setConversationActive(true);
      beginListeningTurn();
      return;
    }

    // While active: tapping orb while listening sends current speech right away,
    // or tapping while Siri is speaking interrupts Siri to start listening again!
    if (phase === 'listening') {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        speechDetectedRef.current = true;
        mediaRecorderRef.current.stop();
      }
      return;
    }

    if (phase === 'speaking') {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      scheduleNextListeningTurn();
    }
  };

  const matchedSchemeObj = replyData?.matchedSchemeSlug
    ? schemes.find((s) => s.slug === replyData.matchedSchemeSlug)
    : null;

  const statusMessage =
    phase === 'listening'
      ? hearingVoiceNow
        ? t('yourSiri.listeningSpeech')
        : t('yourSiri.listening')
      : phase === 'thinking'
        ? t('yourSiri.thinking')
        : phase === 'speaking'
          ? t('yourSiri.speaking')
          : t('yourSiri.tapToSpeak');

  const orbScale = phase === 'listening' ? 1 + (micLevel / 100) * 0.16 : 1;

  return (
    <>
      <button
        type="button"
        className="siri-launcher"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={t('yourSiri.buttonLabel')}
      >
        <span className="siri-mini-orb" aria-hidden="true" />
        <span>{t('yourSiri.buttonLabel')}</span>
      </button>

      {isOpen && (
        <aside className="siri-popup" role="dialog" aria-label={t('yourSiri.title')}>
          <div className="siri-header">
            <div className="siri-title-wrap">
              <span className="siri-mini-orb" aria-hidden="true" />
              <div>
                <h3 className="siri-title">{t('yourSiri.title')}</h3>
                <p className="siri-sub">{t('yourSiri.subtitle')}</p>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                stopAllVoiceActivity();
                setIsOpen(false);
              }}
              aria-label="Close AI Voice Chat"
            >
              ✕
            </button>
          </div>

          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 0, marginBottom: '0.65rem' }}>
            {t('yourSiri.voiceOnlyNote')}
          </p>

          {isFileProtocol && (
            <div className="banner banner-warning" style={{ fontSize: '0.8rem', padding: '0.6rem 0.75rem' }}>
              {t('yourSiri.fileProtocolHint')}
            </div>
          )}

          <div className="siri-lang-row">
            <button
              type="button"
              className={`pill-btn ${voiceLang === 'en' ? 'selected' : ''}`}
              onClick={() => setVoiceLang('en')}
              disabled={phase === 'listening' || phase === 'thinking'}
            >
              🎙️ {t('yourSiri.speakEnglish')}
            </button>
            <button
              type="button"
              className={`pill-btn ${voiceLang === 'hi' ? 'selected' : ''}`}
              onClick={() => setVoiceLang('hi')}
              disabled={phase === 'listening' || phase === 'thinking'}
            >
              🎙️ {t('yourSiri.speakHindi')}
            </button>
          </div>

          <div className="siri-orb-stage">
            <button
              type="button"
              className={`siri-orb-btn ${phase === 'listening' ? 'listening' : ''} ${phase === 'speaking' ? 'speaking' : ''}`}
              style={{ transform: `scale(${orbScale})` }}
              onClick={handleOrbClick}
              disabled={!voiceSupported || phase === 'thinking'}
              aria-label={statusMessage}
            >
              {phase === 'listening'
                ? hearingVoiceNow
                  ? '🎙️'
                  : '👂'
                : phase === 'thinking'
                  ? '⏳'
                  : phase === 'speaking'
                    ? '🔊'
                    : '🎙️'}
            </button>
            <p className="siri-status-text">{statusMessage}</p>

            {conversationActive && (
              <div className="meta-row" style={{ marginTop: '0.7rem', justifyContent: 'center' }}>
                {phase === 'listening' && hearingVoiceNow && (
                  <button type="button" className="btn btn-primary btn-sm" onClick={handleOrbClick}>
                    {t('yourSiri.sendNow')}
                  </button>
                )}
                <button type="button" className="btn btn-sm" onClick={stopAllVoiceActivity}>
                  ⏹️ {t('yourSiri.endConversation')}
                </button>
              </div>
            )}
          </div>

          {!voiceSupported && (
            <div className="banner banner-warning">{t('yourSiri.unsupported')}</div>
          )}

          {errorText && <div className="banner banner-danger">{errorText}</div>}

          {turns.slice(-4).map((turn, idx) => (
            <div key={idx} className="siri-caption-box">
              <div className="meta-row" style={{ justifyContent: 'space-between' }}>
                <strong>
                  {turn.role === 'user' ? t('yourSiri.youSaid') : t('yourSiri.assistantReply')}
                </strong>
                {turn.role === 'assistant' && idx === turns.slice(-4).length - 1 && replyData && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => speakText(replyData.replyText, replyData.replyLang, false)}
                  >
                    🔊 {t('yourSiri.replayVoice')}
                  </button>
                )}
              </div>
              <p>{turn.text}</p>
            </div>
          ))}

          {replyData && (replyData.sourceMode || replyData.machineTranslated || replyData.officialUrl || matchedSchemeObj) && (
            <div className="siri-caption-box">
              <div className="meta-row" style={{ marginBottom: '0.45rem' }}>
                {replyData.sourceMode === 'live_page' && (
                  <span className="badge badge-success">
                    {i18n.language === 'hi' ? 'लाइव आधिकारिक पृष्ठ' : 'Live Official Page'}
                  </span>
                )}
                {replyData.sourceMode === 'corpus_snapshot' && (
                  <span className="badge badge-primary">
                    {i18n.language === 'hi' ? 'सहेजा आधिकारिक स्नैपशॉट' : 'Saved Official Snapshot'}
                  </span>
                )}
                {replyData.sourceMode === 'saved_catalog' && (
                  <span className="badge badge-muted">
                    {i18n.language === 'hi' ? 'सहेजा डेटा कैटलॉग' : 'Saved Catalog'}
                  </span>
                )}
                {replyData.machineTranslated && (
                  <span className="badge badge-muted">{t('yourSiri.machineTranslated')}</span>
                )}
              </div>

              <div className="meta-row" style={{ justifyContent: 'space-between' }}>
                {replyData.officialUrl && (
                  <a href={replyData.officialUrl} target="_blank" rel="noopener noreferrer">
                    {t('schemeCard.officialSource')} ↗
                  </a>
                )}
                {matchedSchemeObj && onOpenScheme && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      stopAllVoiceActivity();
                      onOpenScheme(matchedSchemeObj);
                    }}
                  >
                    {t('yourSiri.openScheme')}
                  </button>
                )}
              </div>
            </div>
          )}
        </aside>
      )}
    </>
  );
}
