import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { apiFetch, type VoiceMediaStateDto } from "./api";
import { useSession } from "./auth-client";
import { useGateway, type VoiceSignalDispatch } from "./gateway-client";

export interface ActiveVoiceChannel {
  guildId: string;
  channelId: string;
  channelName: string;
  guildName: string;
}

interface VoiceContextValue {
  activeChannel: ActiveVoiceChannel | null;
  connectionStatus: "disconnected" | "connecting" | "connected";
  selfMute: boolean;
  selfDeaf: boolean;
  speakingUsers: Record<string, boolean>;
  peerStates: Record<string, RTCPeerConnectionState>;
  audioInputs: MediaDeviceInfo[];
  audioOutputs: MediaDeviceInfo[];
  selectedInputId: string;
  selectedOutputId: string;
  musicVolume: number;
  activeMedia: VoiceMediaStateDto | null;
  joinVoice: (params: ActiveVoiceChannel) => Promise<void>;
  leaveVoice: () => void;
  toggleMute: () => void;
  toggleDeafen: () => void;
  selectAudioInput: (deviceId: string) => Promise<void>;
  selectAudioOutput: (deviceId: string) => Promise<void>;
  setMusicVolume: (volume: number) => void;
  refreshDevices: () => Promise<void>;
}

const VoiceContext = createContext<VoiceContextValue>({
  activeChannel: null,
  connectionStatus: "disconnected",
  selfMute: false,
  selfDeaf: false,
  speakingUsers: {},
  peerStates: {},
  audioInputs: [],
  audioOutputs: [],
  selectedInputId: "",
  selectedOutputId: "",
  musicVolume: 0.65,
  activeMedia: null,
  joinVoice: async () => {},
  leaveVoice: () => {},
  toggleMute: () => {},
  toggleDeafen: () => {},
  selectAudioInput: async () => {},
  selectAudioOutput: async () => {},
  setMusicVolume: () => {},
  refreshDevices: async () => {},
});

interface PeerEntry {
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  makingOffer: boolean;
  ignoreOffer: boolean;
  pendingIce: RTCIceCandidateInit[];
}

export function VoiceProvider({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession();
  const {
    connectionState,
    getVoiceParticipants,
    getVoiceMediaState,
    sendVoiceStateUpdate,
    sendVoiceSignal,
    subscribeVoiceSignal,
  } = useGateway();

  const myUserId = session?.user?.id ?? null;

  const [activeChannel, setActiveChannel] = useState<ActiveVoiceChannel | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<
    "disconnected" | "connecting" | "connected"
  >("disconnected");
  const [selfMute, setSelfMute] = useState(false);
  const [selfDeaf, setSelfDeaf] = useState(false);
  const [speakingUsers, setSpeakingUsers] = useState<Record<string, boolean>>({});
  const [peerStates, setPeerStates] = useState<Record<string, RTCPeerConnectionState>>({});
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [audioOutputs, setAudioOutputs] = useState<MediaDeviceInfo[]>([]);
  const [selectedInputId, setSelectedInputId] = useState("");
  const [selectedOutputId, setSelectedOutputId] = useState("");
  const [musicVolume, setMusicVolumeState] = useState(0.65);

  const localStreamRef = useRef<MediaStream | null>(null);
  const iceServersRef = useRef<RTCIceServer[] | null>(null);
  const peersRef = useRef<Map<string, PeerEntry>>(new Map());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analysersRef = useRef<Map<string, { analyser: AnalyserNode; lastSpokeAt: number }>>(
    new Map(),
  );
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeChannelRef = useRef<ActiveVoiceChannel | null>(null);
  const selfMuteRef = useRef(selfMute);
  const selfDeafRef = useRef(selfDeaf);

  activeChannelRef.current = activeChannel;
  selfMuteRef.current = selfMute;
  selfDeafRef.current = selfDeaf;

  const refreshDevices = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setAudioInputs(devices.filter((d) => d.kind === "audioinput"));
      setAudioOutputs(devices.filter((d) => d.kind === "audiooutput"));
    } catch {
      // Ignore enumerateDevices errors
    }
  }, []);

  const attachAnalyser = useCallback((userId: string, stream: MediaStream) => {
    if (typeof window === "undefined") return;
    try {
      if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
        audioCtxRef.current = new AudioContext();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") {
        void ctx.resume();
      }
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analysersRef.current.set(userId, { analyser, lastSpokeAt: 0 });
    } catch {
      // Ignore Web Audio API errors
    }
  }, []);

  const cleanupPeer = useCallback((peerId: string) => {
    const entry = peersRef.current.get(peerId);
    if (!entry) return;
    try {
      entry.pc.close();
    } catch {
      // Ignore
    }
    entry.audioEl.srcObject = null;
    entry.audioEl.remove();
    peersRef.current.delete(peerId);
    analysersRef.current.delete(peerId);
    setPeerStates((prev) => {
      if (!(peerId in prev)) return prev;
      const next = { ...prev };
      delete next[peerId];
      return next;
    });
    setSpeakingUsers((prev) => {
      if (!(peerId in prev)) return prev;
      const next = { ...prev };
      delete next[peerId];
      return next;
    });
  }, []);

  const cleanupAll = useCallback(() => {
    for (const peerId of Array.from(peersRef.current.keys())) {
      cleanupPeer(peerId);
    }
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }
    if (myUserId) {
      analysersRef.current.delete(myUserId);
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    if (musicAudioRef.current) {
      musicAudioRef.current.pause();
      musicAudioRef.current.src = "";
    }
    setSpeakingUsers({});
    setPeerStates({});
    setConnectionStatus("disconnected");
  }, [cleanupPeer, myUserId]);

  const leaveVoice = useCallback(() => {
    const current = activeChannelRef.current;
    if (current) {
      sendVoiceStateUpdate({
        guildId: current.guildId,
        channelId: null,
        selfMute: selfMuteRef.current,
        selfDeaf: selfDeafRef.current,
      });
    }
    setActiveChannel(null);
    cleanupAll();
  }, [cleanupAll, sendVoiceStateUpdate]);

  const createPeerConnection = useCallback(
    (peerId: string, channelId: string, shouldOffer: boolean) => {
      const existing = peersRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({
        iceServers: iceServersRef.current ?? [
          { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
        ],
      });

      const audioEl = document.createElement("audio");
      audioEl.autoplay = true;
      audioEl.muted = selfDeafRef.current;
      if (selectedOutputId && "setSinkId" in audioEl) {
        void (audioEl as HTMLAudioElement & { setSinkId: (id: string) => Promise<void> }).setSinkId(
          selectedOutputId,
        );
      }

      const entry: PeerEntry = {
        pc,
        audioEl,
        makingOffer: false,
        ignoreOffer: false,
        pendingIce: [],
      };
      peersRef.current.set(peerId, entry);

      const localStream = localStreamRef.current;
      if (localStream) {
        for (const track of localStream.getAudioTracks()) {
          pc.addTrack(track, localStream);
        }
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendVoiceSignal({
            targetUserId: peerId,
            channelId,
            signal: {
              type: "ice-candidate",
              candidate: {
                candidate: event.candidate.candidate,
                sdpMid: event.candidate.sdpMid,
                sdpMLineIndex: event.candidate.sdpMLineIndex,
                usernameFragment: event.candidate.usernameFragment,
              },
            },
          });
        }
      };

      pc.ontrack = (event) => {
        const remoteStream = event.streams[0] ?? new MediaStream([event.track]);
        entry.audioEl.srcObject = remoteStream;
        void entry.audioEl.play().catch(() => {});
        attachAnalyser(peerId, remoteStream);
      };

      pc.onconnectionstatechange = () => {
        setPeerStates((prev) => ({ ...prev, [peerId]: pc.connectionState }));
        if (pc.connectionState === "failed") {
          pc.restartIce();
        }
      };

      if (shouldOffer) {
        void (async () => {
          try {
            entry.makingOffer = true;
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            if (pc.localDescription?.sdp) {
              sendVoiceSignal({
                targetUserId: peerId,
                channelId,
                signal: { type: "offer", sdp: pc.localDescription.sdp },
              });
            }
          } catch {
            // Ignore negotiation errors
          } finally {
            entry.makingOffer = false;
          }
        })();
      }

      return entry;
    },
    [attachAnalyser, selectedOutputId, sendVoiceSignal],
  );

  const joinVoice = useCallback(
    async (params: ActiveVoiceChannel) => {
      if (!myUserId) return;
      if (activeChannelRef.current?.channelId === params.channelId) return;

      if (activeChannelRef.current) {
        leaveVoice();
      }

      setConnectionStatus("connecting");

      try {
        if (!iceServersRef.current) {
          const res = await apiFetch<{ iceServers: RTCIceServer[] }>("/api/voice/ice-servers");
          iceServersRef.current = res.iceServers;
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            deviceId: selectedInputId ? { exact: selectedInputId } : undefined,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });

        for (const track of stream.getAudioTracks()) {
          track.enabled = !selfMuteRef.current && !selfDeafRef.current;
        }
        localStreamRef.current = stream;
        attachAnalyser(myUserId, stream);
        void refreshDevices();

        setActiveChannel(params);
        setConnectionStatus("connected");

        sendVoiceStateUpdate({
          guildId: params.guildId,
          channelId: params.channelId,
          selfMute: selfMuteRef.current,
          selfDeaf: selfDeafRef.current,
        });

        // Initiate WebRTC offers to all human peers already in the channel
        const existingParticipants = getVoiceParticipants(params.channelId);
        for (const p of existingParticipants) {
          if (p.userId !== myUserId && !p.user.isBot) {
            createPeerConnection(p.userId, params.channelId, true);
          }
        }
      } catch (err) {
        cleanupAll();
        setActiveChannel(null);
        const msg =
          err instanceof Error ? err.message : "Could not access microphone for voice chat";
        toast.error(msg);
      }
    },
    [
      attachAnalyser,
      cleanupAll,
      createPeerConnection,
      getVoiceParticipants,
      leaveVoice,
      myUserId,
      refreshDevices,
      selectedInputId,
      sendVoiceStateUpdate,
    ],
  );

  // Sync peers when participants join/leave the active voice channel
  const participants = activeChannel ? getVoiceParticipants(activeChannel.channelId) : [];
  const activeMedia = activeChannel ? getVoiceMediaState(activeChannel.channelId) : null;

  useEffect(() => {
    if (!activeChannel || !myUserId) return;
    const humanIds = new Set(
      participants.filter((p) => p.userId !== myUserId && !p.user.isBot).map((p) => p.userId),
    );

    for (const peerId of Array.from(peersRef.current.keys())) {
      if (!humanIds.has(peerId)) {
        cleanupPeer(peerId);
      }
    }
  }, [activeChannel, cleanupPeer, myUserId, participants]);

  // Handle incoming WebRTC signaling
  useEffect(() => {
    return subscribeVoiceSignal(async (ev: VoiceSignalDispatch) => {
      const current = activeChannelRef.current;
      if (!current || ev.channelId !== current.channelId || !myUserId) return;

      const entry = createPeerConnection(ev.fromUserId, ev.channelId, false);
      const { pc } = entry;
      const polite = myUserId < ev.fromUserId;

      try {
        if (ev.signal.type === "offer") {
          const offerCollision = entry.makingOffer || pc.signalingState !== "stable";
          entry.ignoreOffer = !polite && offerCollision;
          if (entry.ignoreOffer) return;

          await pc.setRemoteDescription({ type: "offer", sdp: ev.signal.sdp });
          for (const ice of entry.pendingIce.splice(0)) {
            await pc.addIceCandidate(ice);
          }
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          if (pc.localDescription?.sdp) {
            sendVoiceSignal({
              targetUserId: ev.fromUserId,
              channelId: ev.channelId,
              signal: { type: "answer", sdp: pc.localDescription.sdp },
            });
          }
        } else if (ev.signal.type === "answer") {
          await pc.setRemoteDescription({ type: "answer", sdp: ev.signal.sdp });
          for (const ice of entry.pendingIce.splice(0)) {
            await pc.addIceCandidate(ice);
          }
        } else if (ev.signal.type === "ice-candidate") {
          if (pc.remoteDescription) {
            await pc.addIceCandidate(ev.signal.candidate);
          } else {
            entry.pendingIce.push(ev.signal.candidate);
          }
        }
      } catch {
        // Ignore transient signaling errors
      }
    });
  }, [createPeerConnection, myUserId, sendVoiceSignal, subscribeVoiceSignal]);

  // VAD speaking detection loop
  useEffect(() => {
    if (!activeChannel) return;
    const buf = new Uint8Array(128);

    const timer = window.setInterval(() => {
      const nextSpeaking: Record<string, boolean> = {};
      const now = Date.now();

      for (const [uid, { analyser, lastSpokeAt }] of analysersRef.current.entries()) {
        if (uid === myUserId && (selfMuteRef.current || selfDeafRef.current)) {
          nextSpeaking[uid] = false;
          continue;
        }
        analyser.getByteFrequencyData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i += 1) {
          sum += buf[i]!;
        }
        const avg = sum / buf.length;
        const isLoud = avg > 14;
        if (isLoud) {
          analysersRef.current.set(uid, { analyser, lastSpokeAt: now });
          nextSpeaking[uid] = true;
        } else {
          nextSpeaking[uid] = now - lastSpokeAt < 250;
        }
      }

      if (activeMedia?.status === "playing" && activeMedia.botUserId) {
        nextSpeaking[activeMedia.botUserId] = true;
      }

      setSpeakingUsers(nextSpeaking);
    }, 100);

    return () => window.clearInterval(timer);
  }, [activeChannel, activeMedia?.botUserId, activeMedia?.status, myUserId]);

  // Synced MusicBot audio playback
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!musicAudioRef.current) {
      musicAudioRef.current = new Audio();
      musicAudioRef.current.crossOrigin = "anonymous";
    }
    const audio = musicAudioRef.current;

    if (!activeChannel || !activeMedia || !activeMedia.track || activeMedia.status === "stopped") {
      audio.pause();
      audio.src = "";
      return;
    }

    const proxyUrl = `/api/voice/audio-proxy?url=${encodeURIComponent(activeMedia.track.url)}`;
    if (!audio.src.endsWith(proxyUrl)) {
      audio.src = proxyUrl;
    }

    const botVol = Math.max(0, Math.min(1, activeMedia.volume / 100));
    audio.volume = selfDeaf ? 0 : botVol * musicVolume;
    audio.muted = selfDeaf;

    if (activeMedia.status === "playing") {
      if (activeMedia.track.durationSec && activeMedia.startedAtMs) {
        const expectedPos =
          activeMedia.positionSec + Math.max(0, (Date.now() - activeMedia.startedAtMs) / 1000);
        if (Math.abs(audio.currentTime - expectedPos) > 2.5) {
          audio.currentTime = expectedPos;
        }
      }
      void audio.play().catch(() => {});
    } else if (activeMedia.status === "paused") {
      audio.pause();
    }
  }, [activeChannel, activeMedia, musicVolume, selfDeaf]);

  const toggleMute = useCallback(() => {
    const nextMute = !selfMuteRef.current;
    setSelfMute(nextMute);
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getAudioTracks()) {
        track.enabled = !nextMute && !selfDeafRef.current;
      }
    }
    if (activeChannelRef.current) {
      sendVoiceStateUpdate({
        guildId: activeChannelRef.current.guildId,
        channelId: activeChannelRef.current.channelId,
        selfMute: nextMute,
        selfDeaf: selfDeafRef.current,
      });
    }
  }, [sendVoiceStateUpdate]);

  const toggleDeafen = useCallback(() => {
    const nextDeaf = !selfDeafRef.current;
    const nextMute = nextDeaf ? true : selfMuteRef.current;
    setSelfDeaf(nextDeaf);
    setSelfMute(nextMute);

    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getAudioTracks()) {
        track.enabled = !nextMute && !nextDeaf;
      }
    }
    for (const entry of peersRef.current.values()) {
      entry.audioEl.muted = nextDeaf;
    }
    if (musicAudioRef.current) {
      musicAudioRef.current.muted = nextDeaf;
    }
    if (activeChannelRef.current) {
      sendVoiceStateUpdate({
        guildId: activeChannelRef.current.guildId,
        channelId: activeChannelRef.current.channelId,
        selfMute: nextMute,
        selfDeaf: nextDeaf,
      });
    }
  }, [sendVoiceStateUpdate]);

  useEffect(() => {
    function handleVisibility() {
      if (document.visibilityState === "visible" && audioCtxRef.current?.state === "suspended") {
        void audioCtxRef.current.resume().catch(() => {});
      }
    }
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;

    if (!activeChannel) {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = "none";
      return;
    }

    const currentMedia = getVoiceMediaState(activeChannel.guildId);
    const track = currentMedia?.track;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track ? track.title : "Cord Voice Channel",
      artist: track?.author ?? "Cord Voice",
      album: "Cord",
      artwork: track?.thumbnailUrl
        ? [{ src: track.thumbnailUrl, sizes: "512x512", type: "image/jpeg" }]
        : [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    });
    navigator.mediaSession.playbackState =
      track && currentMedia?.status === "paused" ? "paused" : "playing";
  }, [activeChannel, getVoiceMediaState]);

  const selectAudioInput = useCallback(
    async (deviceId: string) => {
      setSelectedInputId(deviceId);
      if (!localStreamRef.current) return;
      try {
        const nextStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            deviceId: deviceId ? { exact: deviceId } : undefined,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        const newTrack = nextStream.getAudioTracks()[0];
        if (!newTrack) return;
        newTrack.enabled = !selfMuteRef.current && !selfDeafRef.current;

        for (const oldTrack of localStreamRef.current.getAudioTracks()) {
          oldTrack.stop();
        }
        localStreamRef.current = nextStream;

        for (const entry of peersRef.current.values()) {
          for (const sender of entry.pc.getSenders()) {
            if (sender.track?.kind === "audio") {
              await sender.replaceTrack(newTrack);
            }
          }
        }
        if (myUserId) {
          attachAnalyser(myUserId, nextStream);
        }
      } catch {
        toast.error("Failed to switch microphone device");
      }
    },
    [attachAnalyser, myUserId],
  );

  const selectAudioOutput = useCallback(async (deviceId: string) => {
    setSelectedOutputId(deviceId);
    for (const entry of peersRef.current.values()) {
      if ("setSinkId" in entry.audioEl) {
        try {
          await (
            entry.audioEl as HTMLAudioElement & { setSinkId: (id: string) => Promise<void> }
          ).setSinkId(deviceId);
        } catch {
          // Ignore unsupported sinkId
        }
      }
    }
  }, []);

  // Clean up on gateway disconnect or page unload
  useEffect(() => {
    if (connectionState === "disconnected" && activeChannelRef.current) {
      setActiveChannel(null);
      cleanupAll();
    }
  }, [cleanupAll, connectionState]);

  useEffect(() => {
    const onUnload = () => {
      cleanupAll();
    };
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      cleanupAll();
    };
  }, [cleanupAll]);

  return (
    <VoiceContext.Provider
      value={{
        activeChannel,
        connectionStatus,
        selfMute,
        selfDeaf,
        speakingUsers,
        peerStates,
        audioInputs,
        audioOutputs,
        selectedInputId,
        selectedOutputId,
        musicVolume,
        activeMedia,
        joinVoice,
        leaveVoice,
        toggleMute,
        toggleDeafen,
        selectAudioInput,
        selectAudioOutput,
        setMusicVolume: setMusicVolumeState,
        refreshDevices,
      }}
    >
      {children}
    </VoiceContext.Provider>
  );
}

export function useVoice() {
  return useContext(VoiceContext);
}