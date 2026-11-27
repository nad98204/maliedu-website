import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactPlayer from 'react-player';
import YouTubeLessonPlayer from './YouTubeLessonPlayer';
import { getCourseYouTubeId, getCourseYouTubeWatchUrl, normalizeCourseVideoProvider, normalizeYouTubePlaybackMode } from '../utils/courseVideo';
import { resolveLongVanMediaUrl } from '../utils/longVanMedia';
import { CheckCircle, ChevronDown, ExternalLink, Lock, Play, RefreshCw, Settings, WifiOff } from 'lucide-react';

const PLAYER_LOAD_TIMEOUT_MS = 20_000;

const parseVideoUrl = (value, selectedQuality) => {
    if (!value || typeof value !== 'string') return { default: null, qualities: {} };

    const source = value.trim();

    // Handle JSON format: {"720p": "url1", "1080p": "url2"}
    if (source.startsWith('{')) {
        try {
            const qualities = JSON.parse(source);
            const keys = Object.keys(qualities);
            return {
                default: qualities[selectedQuality] || qualities[keys[0]] || null,
                qualities,
            };
        } catch (error) {
            console.error('Error parsing video qualities JSON:', error);
        }
    }

    // Handle comma format: 720p:url1,1080p:url2
    if (source.includes(':http') && source.includes(',')) {
        const qualities = {};
        source.split(',').forEach((part) => {
            const [label, ...srcParts] = part.split(':');
            if (label && srcParts.length > 0) {
                qualities[label.trim()] = srcParts.join(':').trim();
            }
        });
        const keys = Object.keys(qualities);
        return {
            default: qualities[selectedQuality] || qualities[keys[0]] || null,
            qualities,
        };
    }

    return { default: source, qualities: {} };
};

const getPlayableUrl = (value) => {
    if (!value || typeof value !== 'string') return null;
    const source = value.trim();
    if (!source) return null;

    if (source.startsWith('<iframe') && source.includes('src="')) {
        const match = source.match(/src="([^"]+)"/);
        if (match?.[1]) return match[1];
    }

    if (/^[a-zA-Z0-9_-]{11}$/.test(source)) {
        return `https://www.youtube.com/watch?v=${source}`;
    }

    if (
        !source.startsWith('http')
        && !source.startsWith('//')
        && source.includes('.')
        && !source.includes(' ')
    ) {
        return `https://${source}`;
    }

    return source;
};

const getMediaPathname = (value) => {
    if (!value) return '';
    try {
        const baseOrigin = globalThis.location?.origin || 'https://localhost';
        return new URL(value, baseOrigin).pathname.toLowerCase();
    } catch {
        return String(value).split(/[?#]/)[0].toLowerCase();
    }
};

const isDirectVideoFile = (value) => /\.(?:mp4|m4v|webm|ogg|ogv|mov)$/.test(getMediaPathname(value));
const isHlsStream = (value) => /\.m3u8$/.test(getMediaPathname(value));

const getMediaErrorMessage = (event) => {
    const mediaError = event?.currentTarget?.error || event?.target?.error;
    switch (mediaError?.code) {
        case 1:
            return 'Video đã bị dừng tải. Vui lòng thử lại.';
        case 2:
            return 'Kết nối mạng bị gián đoạn khi tải video.';
        case 3:
            return 'Thiết bị không giải mã được video này.';
        case 4:
            return 'Định dạng hoặc đường dẫn video không được thiết bị hỗ trợ.';
        default:
            return 'Không tải được video. Vui lòng kiểm tra mạng và thử lại.';
    }
};

const VideoWrapper = ({
    videoUrl,
    videoProvider = 's3',
    youtubePlaybackMode = 'embed',
    videoLoading = false,
    videoError = '',
    onRetryVideo,
    title,
    onEnded,
    onDuration,
    onProgress,
    playing,
    setPlaying,
    isCompleted,
    onMarkComplete,
    sections = [],
    currentLessonId,
    onLessonSelect,
    isPreviewMode = false,
    previewableLessonKeys = [],
    children
}) => {
    const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
    const [isQualityOpen, setIsQualityOpen] = useState(false);
    const [selectedQuality, setSelectedQuality] = useState('720p');
    const [playerAttempt, setPlayerAttempt] = useState(0);
    const [playerStatus, setPlayerStatus] = useState('loading');
    const [playerError, setPlayerError] = useState('');
    const lastPlaybackTime = useRef(0);
    const pendingResumeTime = useRef(0);
    const [isOnline, setIsOnline] = useState(() => (
        typeof navigator === 'undefined' ? true : navigator.onLine
    ));

    const videoData = useMemo(
        () => parseVideoUrl(videoUrl, selectedQuality),
        [selectedQuality, videoUrl],
    );
    const currentUrl = videoData.qualities[selectedQuality] || videoData.default;
    const playableUrl = resolveLongVanMediaUrl(getPlayableUrl(currentUrl));
    const isYouTube = normalizeCourseVideoProvider(videoProvider, playableUrl) === 'youtube';
    const youtubeId = isYouTube ? getCourseYouTubeId(playableUrl) : '';
    const isExternalYouTube = isYouTube && normalizeYouTubePlaybackMode(youtubePlaybackMode) === 'external';
    const youtubeWatchUrl = isExternalYouTube ? getCourseYouTubeWatchUrl(playableUrl) : '';
    const isFile = playableUrl && isDirectVideoFile(playableUrl);
    const useHLS = playableUrl && isHlsStream(playableUrl);
    const effectiveError = videoError
        || playerError
        || (isYouTube && !youtubeId ? 'Link video YouTube không hợp lệ. Vui lòng báo quản trị viên kiểm tra bài học.' : '')
        || (!isOnline ? 'Thiết bị đang mất kết nối mạng.' : '')
        || (!videoLoading && !playableUrl ? 'Bài học chưa có đường dẫn video hợp lệ.' : '');
    const activeSections = sections.filter(
        (section) => (section.lessons || []).length > 0
    );
    const previewableLessonKeySet = new Set(previewableLessonKeys);

    const markPlayerReady = useCallback(() => {
        setPlayerError('');
        setPlayerStatus('ready');
    }, []);

    const markPlayerLoading = useCallback(() => {
        setPlayerStatus('loading');
    }, []);

    const markPlayerBuffering = useCallback(() => {
        setPlayerStatus('buffering');
    }, []);

    const handleMediaTimeUpdate = useCallback((event) => {
        const media = event?.currentTarget;
        const currentTime = Number(media?.currentTime);
        if (Number.isFinite(currentTime) && currentTime !== lastPlaybackTime.current) {
            lastPlaybackTime.current = currentTime;
            // A download can stall while buffered video is still playing.
            // Only the playback clock tells us whether viewing has stopped.
            markPlayerReady();
        }
        onProgress?.({ playedSeconds: Number.isFinite(currentTime) ? currentTime : 0 });
    }, [markPlayerReady, onProgress]);

    const handleMediaStalled = useCallback((event) => {
        const media = event?.currentTarget;
        if (media?.paused || media?.ended || media?.readyState >= 3) return;
        markPlayerBuffering();
    }, [markPlayerBuffering]);

    const markPlayerFailed = useCallback((message, error) => {
        if (error) console.error('Video playback error:', error);
        setPlaying?.(false);
        setPlayerStatus('error');
        setPlayerError(message || 'Không tải được video. Vui lòng thử lại.');
    }, [setPlaying]);

    const handleRetryPlayer = useCallback(() => {
        pendingResumeTime.current = lastPlaybackTime.current;
        setPlaying?.(false);
        setPlayerError('');
        setPlayerStatus('loading');
        setPlayerAttempt((current) => current + 1);
        onRetryVideo?.();
    }, [onRetryVideo, setPlaying]);

    useEffect(() => {
        const handleOnline = () => {
            setIsOnline(true);
            handleRetryPlayer();
        };
        const handleOffline = () => {
            setIsOnline(false);
            markPlayerFailed('Thiết bị đang mất kết nối mạng.');
        };
        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, [handleRetryPlayer, markPlayerFailed]);

    useEffect(() => {
        if (
            isExternalYouTube
            || videoLoading
            || !playableUrl
            || !['loading', 'buffering'].includes(playerStatus)
        ) return undefined;
        const timerId = window.setTimeout(() => {
            // A slow connection is recoverable. Keep the media element mounted:
            // replacing it with an error screen cancels loading and playback.
            setPlayerStatus('slow');
        }, PLAYER_LOAD_TIMEOUT_MS);
        return () => window.clearTimeout(timerId);
    }, [isExternalYouTube, playableUrl, playerAttempt, playerStatus, videoLoading]);

    useEffect(() => {
        if (isExternalYouTube || !playableUrl || typeof document === 'undefined') return;
        try {
            const origin = new URL(playableUrl, window.location.origin).origin;
            if (origin === window.location.origin) return;
            const hasExistingHint = [...document.head.querySelectorAll('link[data-video-preconnect]')]
                .some((item) => item.dataset.videoPreconnect === origin);
            if (hasExistingHint) return;
            const link = document.createElement('link');
            link.rel = 'preconnect';
            link.href = origin;
            link.crossOrigin = 'anonymous';
            link.dataset.videoPreconnect = origin;
            document.head.appendChild(link);
        } catch {
            // Invalid URLs are handled by the visible player error state.
        }
    }, [isExternalYouTube, playableUrl]);

    const playerKey = `${currentLessonId || 'lesson'}-${selectedQuality}-${playerAttempt}-${playableUrl || 'empty'}`;

    return (
        <div className="mx-auto w-full max-w-6xl" onContextMenu={(e) => e.preventDefault()}>
            {/* 
                Video Sticky Container:
                Dùng flex-shrink-0 để đảm bảo container này KHÔNG BAO GIỜ bị ép nhỏ chiều cao 
                khi keyboard hiện lên và làm layout viewport thay đổi.
            */}
            <div 
                className={`${isExternalYouTube ? 'mx-0' : 'sticky top-16 z-20 -mx-3'} shrink-0 bg-slate-100/90 px-3 pb-2 pt-3 backdrop-blur-md md:static md:m-0 md:bg-transparent md:p-0 md:backdrop-blur-none`}
                style={{ transform: 'translateZ(0)' }}
            >
                <div className="rounded-[24px] border border-slate-200/60 bg-white p-2 shadow-[0_8px_30px_rgb(0,0,0,0.06)] md:rounded-3xl md:p-3">
                    {/* 
                        Khóa cứng aspectRatio và min-height để trình duyệt 
                        không thể render Video mỏng/xẹp (biến dạng).
                    */}
                    <div className={`relative w-full overflow-hidden rounded-xl shadow-sm ${isExternalYouTube && !effectiveError ? 'bg-gradient-to-br from-red-50 via-white to-orange-50' : 'bg-black'}`} style={{ aspectRatio: isExternalYouTube ? undefined : '16/9', minHeight: isExternalYouTube ? '300px' : isYouTube ? '200px' : '180px' }}>
                        <div className={`${isExternalYouTube ? 'min-h-[300px] py-8' : 'absolute inset-0'} flex items-center justify-center`}>
                            {videoLoading ? (
                                <div className="flex flex-col items-center gap-3 text-white/80">
                                    <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/25 border-t-white" />
                                    <p className="text-sm font-bold">Đang chuẩn bị video...</p>
                                </div>
                            ) : effectiveError ? (
                                <div className="max-w-md px-6 text-center text-white">
                                    {isOnline ? (
                                        <RefreshCw className="mx-auto h-8 w-8 text-white/80" />
                                    ) : (
                                        <WifiOff className="mx-auto h-8 w-8 text-white/80" />
                                    )}
                                    <p className="mt-3 text-sm font-extrabold">
                                        {isOnline ? 'Chưa thể mở bài giảng' : 'Thiết bị đang mất kết nối mạng'}
                                    </p>
                                    <p className="mt-2 text-xs leading-relaxed text-white/65">
                                        {isOnline ? effectiveError : 'Hãy bật Wi-Fi hoặc dữ liệu di động rồi thử lại.'}
                                    </p>
                                    <button
                                        type="button"
                                        onClick={handleRetryPlayer}
                                        className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-extrabold text-slate-900 transition hover:bg-slate-100 active:scale-[0.98]"
                                    >
                                        <RefreshCw className="h-4 w-4" />
                                        Tải lại video
                                    </button>
                                </div>
                            ) : isExternalYouTube ? (
                                <div data-youtube-external className="w-full max-w-lg px-5 text-center sm:px-8">
                                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 text-[#B91C1C]">
                                        <Play className="h-7 w-7 fill-current" aria-hidden="true" />
                                    </div>
                                    <h3 className="text-lg font-extrabold leading-snug text-slate-900 sm:text-xl">{title || 'Bài giảng video'}</h3>
                                    <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base">Bài học này mở trên YouTube. Xem xong, bạn quay lại trang này để học tiếp.</p>
                                    <a
                                        href={youtubeWatchUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="mt-5 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#B91C1C] px-6 py-3 text-base font-extrabold text-white shadow-md transition hover:bg-red-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-700"
                                    >
                                        Xem bài học trên YouTube
                                        <ExternalLink className="h-5 w-5 shrink-0" aria-hidden="true" />
                                        <span className="sr-only"> (mở trong tab mới)</span>
                                    </a>
                                    <p className="mt-3 text-xs leading-relaxed text-slate-500">Mở trong tab mới, không đóng trang học hiện tại.</p>
                                </div>
                            ) : isYouTube ? (
                                <YouTubeLessonPlayer
                                    key={playerKey}
                                    videoId={youtubeId}
                                    title={title}
                                    playing={playing}
                                    setPlaying={setPlaying}
                                    onReady={markPlayerReady}
                                    onBuffering={markPlayerBuffering}
                                    onError={markPlayerFailed}
                                    onEnded={onEnded}
                                    onDuration={onDuration}
                                    onTimeUpdate={handleMediaTimeUpdate}
                                />
                            ) : videoProvider === 'bunny' && playableUrl ? (
                                <iframe
                                    key={playerKey}
                                    src={playableUrl}
                                    title={title || 'Bài giảng Bunny Stream'}
                                    className="h-full w-full border-0"
                                    loading="eager"
                                    allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen"
                                    allowFullScreen
                                    referrerPolicy="strict-origin-when-cross-origin"
                                    onLoad={markPlayerReady}
                                    onError={(error) => markPlayerFailed(
                                        'Không kết nối được máy chủ video Bunny. Vui lòng thử lại.',
                                        error,
                                    )}
                                />
                            ) : (isFile && !useHLS) ? (
                                <video
                                    key={playerKey}
                                    src={playableUrl}
                                    className="h-full w-full object-contain"
                                    controls
                                    playsInline
                                    autoPlay={playing}
                                    preload="metadata"
                                    controlsList="nodownload"
                                    onContextMenu={(e) => e.preventDefault()}
                                    onEnded={onEnded}
                                    onTimeUpdate={handleMediaTimeUpdate}
                                    onLoadedMetadata={(e) => {
                                        const media = e.currentTarget;
                                        if (pendingResumeTime.current > 0 && Number.isFinite(media.duration)) {
                                            media.currentTime = Math.min(pendingResumeTime.current, Math.max(0, media.duration - 0.1));
                                            pendingResumeTime.current = 0;
                                        }
                                        onDuration?.(e.target.duration);
                                        markPlayerReady();
                                    }}
                                    onCanPlay={markPlayerReady}
                                    onLoadStart={markPlayerLoading}
                                    onWaiting={markPlayerBuffering}
                                    onStalled={handleMediaStalled}
                                    onPlaying={markPlayerReady}
                                    onPlay={() => setPlaying?.(true)}
                                    onPause={() => setPlaying?.(false)}
                                    onError={(event) => markPlayerFailed(getMediaErrorMessage(event), event)}
                                />
                            ) : (
                                <ReactPlayer
                                    key={playerKey}
                                    src={playableUrl}
                                    width="100%"
                                    height="100%"
                                    style={{ width: '100%', height: '100%' }}
                                    playing={playing}
                                    controls
                                    playsInline
                                    preload="metadata"
                                    controlsList="nodownload"
                                    onError={(error) => markPlayerFailed(getMediaErrorMessage(error), error)}
                                    onEnded={onEnded}
                                    onDurationChange={(event) => onDuration?.(event?.currentTarget?.duration)}
                                    onTimeUpdate={handleMediaTimeUpdate}
                                    onCanPlay={markPlayerReady}
                                    onLoadStart={markPlayerLoading}
                                    onWaiting={markPlayerBuffering}
                                    onStalled={handleMediaStalled}
                                    onPlaying={markPlayerReady}
                                    onPlay={() => setPlaying?.(true)}
                                    onPause={() => setPlaying?.(false)}
                                    config={{
                                        youtube: { rel: 0 },
                                    }}
                                />
                            )}

                            {!isExternalYouTube && !videoLoading && !effectiveError && playerStatus === 'loading' && (
                                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/55 text-white/90">
                                    <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/25 border-t-white" />
                                    <p className="text-sm font-bold">Đang tải video...</p>
                                </div>
                            )}

                            {!isExternalYouTube && !videoLoading && !effectiveError && playerStatus === 'buffering' && (
                                <div className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-2 rounded-full bg-black/70 px-3 py-1.5 text-[11px] font-bold text-white shadow-lg">
                                    <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                                    Mạng chậm, đang tải thêm...
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {!isExternalYouTube && !videoLoading && !effectiveError && playerStatus === 'slow' && (
                    <div role="status" className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm leading-relaxed text-amber-900">
                        Video đang tải chậm. Bạn có thể chờ thêm; nếu chưa chạy, hãy bấm “Tải lại video” bên dưới.
                    </div>
                )}

                {!isExternalYouTube && !videoLoading && playableUrl && (
                    <div className="mt-2 flex justify-end px-1">
                        <button
                            type="button"
                            onClick={handleRetryPlayer}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-600 shadow-sm transition hover:border-red-200 hover:text-[#9B2528] active:scale-[0.98]"
                        >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Video không chạy? Tải lại
                        </button>
                    </div>
                )}
                
                {/* Quality Selector (if multiple qualities exist) */}
                {Object.keys(videoData.qualities).length > 0 && (
                    <div className="mt-2 flex justify-end px-2">
                        <div className="relative">
                            <button
                                onClick={() => setIsQualityOpen(!isQualityOpen)}
                                className="flex items-center gap-1.5 rounded-full bg-slate-800/10 px-3 py-1.5 text-xs font-bold text-slate-700 backdrop-blur-sm transition-all hover:bg-slate-800/20"
                            >
                                <Settings className={`h-3.5 w-3.5 ${isQualityOpen ? 'rotate-90' : ''} transition-transform`} />
                                <span>{selectedQuality}</span>
                            </button>
                            
                            {isQualityOpen && (
                                <div className="absolute right-0 bottom-full mb-2 z-50 w-32 overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-xl animate-in fade-in slide-in-from-bottom-2">
                                    <div className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-50 mb-1">
                                        Chất lượng
                                    </div>
                                    {Object.keys(videoData.qualities).map((q) => (
                                        <button
                                            key={q}
                                            onClick={() => {
                                                setPlayerError('');
                                                setPlayerStatus('loading');
                                                setSelectedQuality(q);
                                                setIsQualityOpen(false);
                                            }}
                                            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                                                selectedQuality === q ? 'bg-red-50 text-[#B91C1C]' : 'text-slate-600 hover:bg-slate-50'
                                            }`}
                                        >
                                            {q}
                                            {selectedQuality === q && <CheckCircle className="h-3.5 w-3.5" />}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            <div className="px-4 md:px-0">
                <div className="mt-2 md:hidden">
                    <button
                        onClick={() => setIsSwitcherOpen(!isSwitcherOpen)}
                            className="w-full rounded-3xl border border-slate-100 bg-white px-4 py-3.5 text-left shadow-[0_8px_30px_rgb(0,0,0,0.04)] transition-all hover:bg-slate-50 active:scale-[0.98]"
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <span className="mb-1 flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-[#B91C1C]">
                                        <span className="h-1.5 w-1.5 rounded-full bg-[#B91C1C] animate-pulse"></span>
                                        {isExternalYouTube ? 'Bài học trên YouTube' : 'Đang phát bài giảng'}
                                    </span>
                                    <h2 className="text-sm font-bold leading-relaxed text-slate-800">
                                        {title || 'Đang cập nhật bài học'}
                                    </h2>
                                </div>
                                <ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform ${isSwitcherOpen ? 'rotate-180' : ''}`} />
                            </div>
                        </button>
                        <div className={`mt-2 overflow-hidden transition-all duration-300 ${isSwitcherOpen ? 'max-h-[400px] opacity-100' : 'max-h-0 opacity-0 invisible'}`}>
                            <div className="max-h-[400px] overflow-y-auto rounded-3xl border border-slate-100 bg-white shadow-[0_20px_50px_rgba(0,0,0,0.12)]">
                                {activeSections.map((section, sIdx) => {
                                    const hasSectionTitle = Boolean(section.title?.trim());

                                    return (
                                    <div key={sIdx} className="border-b border-slate-50 py-1 last:border-0">
                                        <div className="flex items-center justify-between border-b border-slate-100/50 bg-slate-50/80 px-4 py-2.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                                            <span>{hasSectionTitle ? section.title : 'Bài học lẻ'}</span>
                                            {!hasSectionTitle && (
                                                <span className="text-[10px] font-medium normal-case tracking-normal text-slate-400">
                                                    {(section.lessons || []).length} bài học
                                                </span>
                                            )}
                                        </div>
                                        <div className="py-1">
                                            {(section.lessons || []).map((lesson, lIdx) => {
                                                const lessonKey = lesson.id || lesson.videoId;
                                                const isActive = lessonKey === currentLessonId;
                                                const isLocked =
                                                    isPreviewMode &&
                                                    !previewableLessonKeySet.has(lessonKey);
                                                return (
                                                    <button
                                                        key={lIdx}
                                                        onClick={() => { onLessonSelect?.(lesson); setIsSwitcherOpen(false); }}
                                                        className={`mx-2 my-1 flex w-[calc(100%-1rem)] items-center gap-3 rounded-2xl px-4 py-3 text-left normal-case tracking-normal transition-all ${isActive ? 'border-l-4 border-[#B91C1C] bg-red-50/60 text-[#B91C1C] font-extrabold' : isLocked ? 'bg-slate-50/80 text-slate-500 hover:bg-amber-50 hover:text-amber-700' : 'text-slate-600 font-medium hover:bg-slate-50/80 hover:text-slate-900'}`}
                                                    >
                                                        <div className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${isActive ? 'bg-[#B91C1C] text-white shadow-md shadow-red-500/20' : 'bg-slate-50 text-slate-400'}`}>
                                                            {isActive ? (
                                                                <Play className="h-3 w-3 fill-current" />
                                                            ) : isLocked ? (
                                                                <Lock className="h-3 w-3" />
                                                            ) : (
                                                                <span className="text-[10px] font-bold">{lIdx + 1}</span>
                                                            )}
                                                        </div>
                                                        <span className="min-w-0 flex-1 text-sm">{lesson.title}</span>
                                                        {isLocked && (
                                                            <span className="shrink-0 rounded-full bg-amber-100 px-2 py-1 text-[10px] font-extrabold text-amber-700">
                                                                Đăng ký
                                                            </span>
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                    );
                                })}
                        </div>
                    </div>
                </div>

                <div className="mt-4 flex flex-col gap-3 md:hidden">
                    <div className="flex flex-col w-full gap-3 md:flex-row md:items-center md:gap-4">
                        <button
                            onClick={onMarkComplete}
                            className={`flex w-full items-center justify-center gap-2.5 rounded-2xl border px-6 py-3.5 text-[13px] font-extrabold active:scale-[0.98] ${isCompleted ? 'border-emerald-100 bg-emerald-50/60 text-emerald-700 shadow-sm shadow-emerald-100/50 hover:bg-emerald-100/80' : 'border-slate-200 bg-white text-slate-500 shadow-sm hover:bg-slate-50'}`}
                        >
                            <CheckCircle className={`h-4.5 w-4.5 ${isCompleted ? 'text-emerald-600' : 'text-slate-300'}`} />
                            <span>{isCompleted ? 'Đã học xong bài này' : 'Tôi đã học xong bài này'}</span>
                        </button>
                    </div>
                </div>

                <div className="mt-5 border-b border-slate-200 md:mt-6" />
                {children}
            </div>
        </div>
    );
};

export default VideoWrapper;
