
import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import * as dashjs from "dashjs";
import mpegts from "mpegts.js";
import type { Channel } from "../types/channel";

interface HomeProps {
    selectedChannel: Channel | null;
}

type PlayerType = "hls" | "dash" | "mpegts" | "native";

export const Home = ({ selectedChannel }: HomeProps) => {
    const videoRef = useRef<HTMLVideoElement>(null);

    const [error, setError] = useState("");
    const [isAudioOnly, setIsAudioOnly] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        const video = videoRef.current;

        if (!video || !selectedChannel) return;

        let hls: Hls | null = null;

        let dashPlayer: ReturnType<
            ReturnType<typeof dashjs.MediaPlayer>["create"]
        > | null = null;

        let tsPlayer: ReturnType<typeof mpegts.createPlayer> | null = null;

        let destroyed = false;
        let recoveryAttempts = 0;
        const MAX_RECOVERY_ATTEMPTS = 3;

        setError("");
        setIsAudioOnly(false);
        setIsLoading(true);

        const url = selectedChannel.link;

        const getExtension = (value: string) => {
            try {
                const pathname = new URL(value).pathname;
                return pathname.split(".").pop()?.toLowerCase() || "";
            } catch {
                return "";
            }
        };

        const getFormat = async (): Promise<PlayerType> => {
            const extension = getExtension(url);

            if (extension === "m3u8") return "hls";
            if (extension === "mpd") return "dash";
            if (extension === "ts") return "mpegts";

            try {
                const response = await fetch(url, {
                    method: "HEAD"
                });

                const contentType =
                    response.headers.get("content-type") || "";

                if (contentType.includes("mpegurl")) return "hls";
                if (contentType.includes("dash+xml")) return "dash";
                if (contentType.includes("mp2t")) return "mpegts";

            } catch {
                // El proveedor puede bloquear solicitudes HEAD mediante CORS.
            }

            return "native";
        };

        const showError = (message: string) => {
            if (destroyed) return;

            setError(message);
            setIsLoading(false);
        };

        const handleMetadata = () => {
            if (destroyed) return;

            setIsLoading(false);

            if (video.videoWidth === 0 && video.videoHeight === 0) {
                setIsAudioOnly(true);
            }
        };

        const handleCanPlay = () => {
            if (!destroyed) setIsLoading(false);
        };

        const handleNativeError = () => {
            if (destroyed || !video.error) return;

            showError(
                "El navegador no puede reproducir esta transmisión."
            );
        };

        video.addEventListener("loadedmetadata", handleMetadata);
        video.addEventListener("canplay", handleCanPlay);
        video.addEventListener("error", handleNativeError);

        const initializePlayer = async () => {
            try {
                const format = await getFormat();

                if (destroyed) return;

                // HLS
                if (format === "hls") {
                    if (Hls.isSupported()) {
                        hls = new Hls({
                            enableWorker: true,

                            liveSyncDurationCount: 3,
                            liveMaxLatencyDurationCount: 8,

                            manifestLoadingMaxRetry: 5,
                            levelLoadingMaxRetry: 5,
                            fragLoadingMaxRetry: 5,

                            manifestLoadingRetryDelay: 1000,
                            levelLoadingRetryDelay: 1000,
                            fragLoadingRetryDelay: 1000,

                            manifestLoadingMaxRetryTimeout: 64000,
                            levelLoadingMaxRetryTimeout: 64000,
                            fragLoadingMaxRetryTimeout: 64000
                        });

                        hls.loadSource(url);
                        hls.attachMedia(video);

                        hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
                            if (destroyed) return;

                            const hasVideo = data.levels.some(
                                level => Boolean(level.videoCodec)
                            );

                            setIsAudioOnly(!hasVideo);
                            setIsLoading(false);
                            recoveryAttempts = 0;
                        });

                        hls.on(Hls.Events.FRAG_LOADED, () => {
                            if (destroyed) return;

                            recoveryAttempts = 0;
                            setIsLoading(false);
                        });

                        hls.on(Hls.Events.ERROR, (_event, data) => {
                            if (destroyed) return;

                            const status = data.response?.code;

                            if (status === 403 || status === 404) {
                                showError(
                                    status === 403
                                        ? "El servidor rechazó el acceso (403)."
                                        : "La transmisión no existe (404)."
                                );
                                return;
                            }

                            if (!data.fatal) return;

                            if (recoveryAttempts >= MAX_RECOVERY_ATTEMPTS) {
                                showError(
                                    "La transmisión se interrumpió. No fue posible reconectar."
                                );
                                return;
                            }

                            recoveryAttempts++;

                            if (
                                data.type === Hls.ErrorTypes.NETWORK_ERROR
                            ) {
                                console.warn(
                                    "Intentando recuperar conexión HLS:",
                                    recoveryAttempts
                                );

                                hls?.startLoad();
                                return;
                            }

                            if (
                                data.type === Hls.ErrorTypes.MEDIA_ERROR
                            ) {
                                console.warn(
                                    "Recuperando error multimedia HLS:",
                                    recoveryAttempts
                                );

                                hls?.recoverMediaError();
                                return;
                            }

                            showError(
                                "La transmisión presentó un error irrecuperable."
                            );
                        });

                    } else if (
                        video.canPlayType("application/vnd.apple.mpegurl")
                    ) {
                        video.src = url;
                        video.load();

                    } else {
                        showError("HLS no es compatible con este navegador.");
                    }
                }

                // MPEG-DASH
                else if (format === "dash") {
                    dashPlayer = dashjs.MediaPlayer().create();
                    dashPlayer.initialize(video, url, true);

                    dashPlayer.on(
                        dashjs.MediaPlayer.events.STREAM_INITIALIZED,
                        () => {
                            if (!destroyed) setIsLoading(false);
                        }
                    );

                    dashPlayer.on(
                        dashjs.MediaPlayer.events.ERROR,
                        () => {
                            showError("Error al reproducir MPEG-DASH.");
                        }
                    );
                }

                // MPEG-TS
                else if (format === "mpegts") {
                    if (!mpegts.isSupported()) {
                        showError(
                            "MPEG-TS no es compatible con este navegador."
                        );
                        return;
                    }

                    tsPlayer = mpegts.createPlayer({
                        type: "mpegts",
                        url,
                        isLive: true
                    });

                    tsPlayer.attachMediaElement(video);
                    tsPlayer.load();

                    tsPlayer.on(
                        mpegts.Events.ERROR,
                        () => {
                            showError("Error al reproducir MPEG-TS.");
                        }
                    );

                    const playPromise = tsPlayer.play();

                    if (playPromise !== undefined) {
                        playPromise.catch(() => {});
                    }
                }

                // Formatos nativos
                else {
                    video.src = url;
                    video.load();

                    video.play().catch(() => {});
                }

            } catch (error) {
                console.error("Error al iniciar el reproductor:", error);

                showError(
                    "No se pudo identificar o iniciar la transmisión."
                );
            }
        };

        initializePlayer();

        return () => {
            destroyed = true;

            video.removeEventListener("loadedmetadata", handleMetadata);
            video.removeEventListener("canplay", handleCanPlay);
            video.removeEventListener("error", handleNativeError);

            hls?.destroy();
            dashPlayer?.destroy();
            tsPlayer?.destroy();

            video.pause();
            video.removeAttribute("src");
            video.load();
        };

    }, [selectedChannel]);

    return (
        <section className="home">
            <div className="player">

                {selectedChannel ? (
                    <>
                        <video
                            ref={videoRef}
                            controls
                            autoPlay
                            playsInline
                            className="video-player"
                        />

                        {isAudioOnly && !error && (
                            <div className="audio-only-message">
                                <span>🔊</span>
                                <h2>SOLO AUDIO</h2>
                                <p>Este canal transmite únicamente sonido.</p>
                            </div>
                        )}

                        {isLoading && !error && (
                            <div className="player-status">
                                <p>
                                    Conectando con {selectedChannel.name}...
                                </p>
                            </div>
                        )}

                        {error && (
                            <div className="player-placeholder">
                                <span>📺</span>
                                <h2>{selectedChannel.name}</h2>
                                <p>{error}</p>
                            </div>
                        )}
                    </>
                ) : (
                    <div className="player-placeholder">
                        <h2>A&L TV</h2>
                        <p>Selecciona un canal para comenzar.</p>
                    </div>
                )}

            </div>

            {selectedChannel && (
                <div className="channel-info">
                    <span className="live-indicator"></span>
                    <h2>{selectedChannel.name}</h2>
                    <p>{selectedChannel.category}</p>
                </div>
            )}
        </section>
    );
};
