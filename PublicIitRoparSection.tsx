import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    fetchIitRoparPublicOverview,
    fetchPhdSeminars,
    payForPhdSeminar,
    postSeminarQuestion,
    updateSeminarDirectoryPicture,
    updateSeminarPicture,
} from './api';

export type ShowcaseLens = 'labs' | 'startups' | 'patents' | 'campus';

export interface IitRoparShowcaseItem {
    id: string;
    lens: ShowcaseLens;
    code: string;
    title: string;
    subtitle: string;
    metric: string;
    description: string;
    equipmentOrStack: string[];
    engagementPath: string;
    departmentId: string;
    departmentLabel: string;
    relatedSeminarCategory?: 'AI & Computing' | 'Hardware & Energy' | 'Sustainability & Bio';
}

export interface SeminarSlide {
    title: string;
    points: string[];
    highlight: string;
}

export interface SeminarQuestion {
    id: string;
    author: string;
    role: string;
    text: string;
    createdAt: string;
}

export interface SeminarRegistration {
    seminarId: string;
    attendeeName: string;
    attendeeEmail: string;
    feeInr: number;
    paymentMethod: string;
    paymentReference: string;
    transactionId: string;
    entryPassCode: string;
    paidAt: string;
}

export interface PhdSeminar {
    id: string;
    title: string;
    speaker: string;
    scholarProgram: string;
    advisor: string;
    department: string;
    category: 'AI & Computing' | 'Hardware & Energy' | 'Sustainability & Bio';
    status: 'Live Now' | 'Upcoming';
    date: string;
    time: string;
    duration: string;
    feeInr: number;
    seatsTotal: number;
    seatsBooked: number;
    abstract: string;
    topics: string[];
    imageUrl?: string;
    speakerImageUrl?: string;
    advisorImageUrl?: string;
    registered: boolean;
    registration: SeminarRegistration | null;
    slides: SeminarSlide[];
    questions: SeminarQuestion[];
}

interface PublicIitRoparSectionProps {
    currentUser?: { name: string; email: string; role: string } | null;
    onNavigate?: (view: any) => void;
}

const CAMPUS_HERO_SRC = '/src/assets/images/iit_ropar_campus_hero_1796381184817.jpg';
const SEMINAR_STAGE_SRC = '/src/assets/images/phd_seminar_auditorium_1796381184864.jpg';

const DEFAULT_SEMINAR_TOPIC_IMAGES: Record<string, string> = {
    sem_neuromorphic_edge: '/src/assets/images/sem_neuromorphic_chip_1796387197603.jpg',
    sem_agrisensing_awadh: '/src/assets/images/sem_lorawan_watershed_1796387198002.jpg',
    sem_indic_asr: '/src/assets/images/sem_speech_acoustics_1796387199245.jpg',
    sem_hydrogen_pem: '/src/assets/images/sem_green_hydrogen_1796387199062.jpg',
    sem_dist_llm_sys: '/src/assets/images/sem_llm_gpu_cluster_1796387199333.jpg',
    sem_riscv_fault: '/src/assets/images/sem_riscv_fpga_security_1796387200653.jpg',
};

const DEFAULT_SEMINAR_SPEAKER_IMAGES: Record<string, string> = {
    sem_neuromorphic_edge: '/src/assets/images/speaker_raghavendra_1796475111700.jpg',
    sem_agrisensing_awadh: '/src/assets/images/speaker_meenakshi_1796475111662.jpg',
    sem_indic_asr: '/src/assets/images/speaker_arjunpreet_1796475111298.jpg',
    sem_hydrogen_pem: '/src/assets/images/speaker_siddharth_1796475112816.jpg',
    sem_dist_llm_sys: '/src/assets/images/speaker_devansh_1796475112813.jpg',
    sem_riscv_fault: '/src/assets/images/speaker_tanvi_1796475112718.jpg',
};

const DEFAULT_SEMINAR_ADVISOR_IMAGES: Record<string, string> = {
    sem_neuromorphic_edge: '/src/assets/images/advisor_brajesh_1796475152239.jpg',
    sem_agrisensing_awadh: '/src/assets/images/advisor_sudeepta_1796475153424.jpg',
    sem_indic_asr: '/src/assets/images/advisor_anusha_1796475154261.jpg',
    sem_hydrogen_pem: '/src/assets/images/advisor_catalysis_1796475154278.jpg',
    sem_dist_llm_sys: '/src/assets/images/advisor_nitin_1796475154762.jpg',
    sem_riscv_fault: '/src/assets/images/advisor_hwsec_1796475155197.jpg',
};

const getNameInitials = (name: string) => {
    const parts = (name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    return (name || 'IR').slice(0, 2).toUpperCase();
};

const LENS_OPTIONS: Array<{ id: ShowcaseLens; label: string }> = [
    { id: 'labs', label: 'Research Testbeds' },
    { id: 'startups', label: 'DeepTech Startups' },
    { id: 'patents', label: 'Patents & Transfers' },
    { id: 'campus', label: 'Clubs & Fests' },
];

const SEMINAR_FILTERS = [
    'All Seminars',
    'Live Now',
    'Upcoming',
    'My Registered',
] as const;

const LENS_CYCLE_MS = 6000;

export const PublicIitRoparSection: React.FC<PublicIitRoparSectionProps> = ({
    currentUser,
    onNavigate,
}) => {
    const activeEmail = (currentUser?.email || 'student@iitrpr.ac.in').trim().toLowerCase();
    const activeName = (currentUser?.name || 'IIT Ropar Student').trim();

    const [showcaseItems, setShowcaseItems] = useState<IitRoparShowcaseItem[]>([]);
    const [activeLens, setActiveLens] = useState<ShowcaseLens>('labs');
    const [selectedShowcaseId, setSelectedShowcaseId] = useState<string>('');
    const [isWorkbenchHovered, setIsWorkbenchHovered] = useState<boolean>(false);
    const [cycleResetTick, setCycleResetTick] = useState<number>(0);

    const [seminars, setSeminars] = useState<PhdSeminar[]>([]);
    const [directoryPictureUrl, setDirectoryPictureUrl] = useState<string>(SEMINAR_STAGE_SRC);
    const [isSeminarsModalOpen, setIsSeminarsModalOpen] = useState<boolean>(false);
    const [seminarFilter, setSeminarFilter] = useState<string>('All Seminars');
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [loading, setLoading] = useState<boolean>(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    // Keep / Upload Picture Modal State
    const [pictureTarget, setPictureTarget] = useState<
        | { kind: 'directory' }
        | { kind: 'seminar'; seminar: PhdSeminar }
        | { kind: 'speaker'; seminar: PhdSeminar }
        | { kind: 'advisor'; seminar: PhdSeminar }
        | null
    >(null);
    const [pictureDraftUrl, setPictureDraftUrl] = useState<string>('');
    const [pictureBusy, setPictureBusy] = useState<boolean>(false);
    const [pictureError, setPictureError] = useState<string | null>(null);

    // Checkout Modal State
    const [checkoutSeminar, setCheckoutSeminar] = useState<PhdSeminar | null>(null);
    const [attendeeName, setAttendeeName] = useState<string>(activeName);
    const [attendeeEmail, setAttendeeEmail] = useState<string>(activeEmail);
    const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card' | 'netbanking'>('upi');
    const [paymentReference, setPaymentReference] = useState<string>('student@okaxis');
    const [checkoutLoading, setCheckoutLoading] = useState<boolean>(false);
    const [checkoutError, setCheckoutError] = useState<string | null>(null);
    const [completedReceipt, setCompletedReceipt] = useState<SeminarRegistration | null>(null);

    // Online Seminar Room State
    const [activeRoomSeminar, setActiveRoomSeminar] = useState<PhdSeminar | null>(null);
    const [slideIdx, setSlideIdx] = useState<number>(0);
    const [audioOn, setAudioOn] = useState<boolean>(true);
    const [captionsOn, setCaptionsOn] = useState<boolean>(true);
    const [handRaised, setHandRaised] = useState<boolean>(false);
    const [questionInput, setQuestionInput] = useState<string>('');
    const [questionBusy, setQuestionBusy] = useState<boolean>(false);
    const [questionError, setQuestionError] = useState<string | null>(null);

    const seminarsSectionRef = useRef<HTMLElement | null>(null);
    const pictureFileInputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        setAttendeeName(activeName);
        setAttendeeEmail(activeEmail);
    }, [activeName, activeEmail]);

    const loadAllPublicData = async (emailForLookup: string) => {
        setLoading(true);
        setLoadError(null);
        try {
            const [overviewRes, semRes] = await Promise.all([
                fetchIitRoparPublicOverview(),
                fetchPhdSeminars(emailForLookup),
            ]);
            if (Array.isArray(overviewRes?.items)) {
                setShowcaseItems(overviewRes.items);
            }
            if (Array.isArray(semRes?.seminars)) {
                setSeminars(semRes.seminars);
            }
            if (typeof semRes?.directoryPictureUrl === 'string') {
                setDirectoryPictureUrl(semRes.directoryPictureUrl);
            }
        } catch (err: any) {
            setLoadError(err?.message || 'Unable to load IIT Ropar showcase and seminar schedule.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadAllPublicData(activeEmail);
    }, [activeEmail]);

    useEffect(() => {
        if (isWorkbenchHovered || isSeminarsModalOpen || checkoutSeminar || activeRoomSeminar || pictureTarget || showcaseItems.length === 0) {
            return;
        }
        const timer = window.setInterval(() => {
            setActiveLens((prev) => {
                const idx = LENS_OPTIONS.findIndex((o) => o.id === prev);
                const next = LENS_OPTIONS[(idx + 1) % LENS_OPTIONS.length];
                return next.id;
            });
            setSelectedShowcaseId('');
        }, LENS_CYCLE_MS);
        return () => window.clearInterval(timer);
    }, [isWorkbenchHovered, isSeminarsModalOpen, checkoutSeminar, activeRoomSeminar, pictureTarget, showcaseItems.length, cycleResetTick]);

    const lensItems = useMemo(
        () => showcaseItems.filter((item) => item.lens === activeLens),
        [showcaseItems, activeLens]
    );

    const activeShowcaseItem = useMemo(() => {
        if (!lensItems.length) return null;
        return lensItems.find((item) => item.id === selectedShowcaseId) || lensItems[0];
    }, [lensItems, selectedShowcaseId]);

    const filteredSeminars = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return seminars.filter((s) => {
            if (seminarFilter === 'Live Now' && s.status !== 'Live Now') return false;
            if (seminarFilter === 'Upcoming' && s.status !== 'Upcoming') return false;
            if (seminarFilter === 'My Registered' && !s.registered) return false;
            if (!q) return true;
            const hay = `${s.title} ${s.speaker} ${s.department} ${s.advisor} ${s.topics.join(' ')}`.toLowerCase();
            return hay.includes(q);
        });
    }, [seminars, seminarFilter, searchQuery]);

    const liveSeminars = useMemo(
        () => seminars.filter((s) => s.status === 'Live Now'),
        [seminars]
    );

    const registeredCount = useMemo(
        () => seminars.filter((s) => s.registered).length,
        [seminars]
    );

    const openSeminarsModal = (defaultFilter: string = 'All Seminars') => {
        setSeminarFilter(defaultFilter);
        setSearchQuery('');
        setIsSeminarsModalOpen(true);
    };

    const scrollToSeminars = () => {
        seminarsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    const openCheckout = (seminar: PhdSeminar) => {
        setCheckoutSeminar(seminar);
        setCompletedReceipt(null);
        setCheckoutError(null);
        setPaymentMethod('upi');
        setPaymentReference(activeEmail.includes('@') ? `${activeEmail.split('@')[0]}@okaxis` : 'scholar@okaxis');
    };

    const handlePaySubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!checkoutSeminar) return;
        setCheckoutError(null);

        if (attendeeName.trim().length < 2) {
            setCheckoutError('Please enter your full name.');
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(attendeeEmail.trim())) {
            setCheckoutError('Please enter a valid email address.');
            return;
        }
        if (paymentReference.trim().length < 3) {
            setCheckoutError('Please enter a valid payment ID or reference.');
            return;
        }

        setCheckoutLoading(true);
        try {
            const res = await payForPhdSeminar(checkoutSeminar.id, {
                attendeeName: attendeeName.trim(),
                attendeeEmail: attendeeEmail.trim().toLowerCase(),
                paymentMethod,
                paymentReference: paymentReference.trim(),
            });
            const updatedSem: PhdSeminar = res.seminar;
            setSeminars((prev) =>
                prev.map((item) => (item.id === updatedSem.id ? updatedSem : item))
            );
            setCompletedReceipt(res.registration);
            setCheckoutSeminar(updatedSem);
        } catch (err: any) {
            setCheckoutError(err?.message || 'Registration payment failed. Please verify inputs.');
        } finally {
            setCheckoutLoading(false);
        }
    };

    const openOnlineRoom = (seminar: PhdSeminar) => {
        setActiveRoomSeminar(seminar);
        setSlideIdx(0);
        setAudioOn(true);
        setCaptionsOn(true);
        setHandRaised(false);
        setQuestionError(null);
        setQuestionInput('');
    };

    const handleEnterAfterPay = () => {
        if (!checkoutSeminar) return;
        const target = checkoutSeminar;
        setCheckoutSeminar(null);
        setCompletedReceipt(null);
        openOnlineRoom(target);
    };

    const handleQuestionSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!activeRoomSeminar) return;
        const text = questionInput.trim();
        if (text.length < 4) {
            setQuestionError('Please enter a question (at least 4 characters).');
            return;
        }
        setQuestionBusy(true);
        setQuestionError(null);
        try {
            const lookupEmail = activeRoomSeminar.registration?.attendeeEmail || attendeeEmail || activeEmail;
            const res = await postSeminarQuestion(activeRoomSeminar.id, {
                email: lookupEmail,
                text,
            });
            const nextQuestions: SeminarQuestion[] = res.questions || [];
            setActiveRoomSeminar((prev) => (prev ? { ...prev, questions: nextQuestions } : prev));
            setSeminars((prev) =>
                prev.map((s) => (s.id === activeRoomSeminar.id ? { ...s, questions: nextQuestions } : s))
            );
            setQuestionInput('');
        } catch (err: any) {
            setQuestionError(err?.message || 'Could not post question.');
        } finally {
            setQuestionBusy(false);
        }
    };

    const handleDownloadNotes = (seminar: PhdSeminar) => {
        const lines: string[] = [
            'INDIAN INSTITUTE OF TECHNOLOGY ROPAR — PHD PUBLIC COLLOQUIUM NOTES',
            `Title: ${seminar.title}`,
            `Speaker: ${seminar.speaker} (${seminar.scholarProgram})`,
            `Department: ${seminar.department} | Advisor: ${seminar.advisor}`,
            `Entry Pass: ${seminar.registration?.entryPassCode || 'VERIFIED'}`,
            '',
            'ABSTRACT',
            seminar.abstract,
            '',
            'SLIDE HIGHLIGHTS',
        ];
        (seminar.slides || []).forEach((sl) => {
            lines.push(`\n${sl.title}`);
            sl.points.forEach((pt) => lines.push(`  - ${pt}`));
            lines.push(`  Key Result: ${sl.highlight}`);
        });
        const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${seminar.id}-notes.txt`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    };

    const openDirectoryPictureModal = () => {
        setPictureError(null);
        setPictureDraftUrl(directoryPictureUrl || SEMINAR_STAGE_SRC);
        setPictureTarget({ kind: 'directory' });
    };

    const openSeminarPictureModal = (sem: PhdSeminar) => {
        setPictureError(null);
        setPictureDraftUrl(sem.imageUrl || '');
        setPictureTarget({ kind: 'seminar', seminar: sem });
    };

    const openPortraitPictureModal = (sem: PhdSeminar, role: 'speaker' | 'advisor') => {
        setPictureError(null);
        const currentUrl =
            role === 'speaker'
                ? sem.speakerImageUrl ?? DEFAULT_SEMINAR_SPEAKER_IMAGES[sem.id] ?? ''
                : sem.advisorImageUrl ?? DEFAULT_SEMINAR_ADVISOR_IMAGES[sem.id] ?? '';
        setPictureDraftUrl(currentUrl);
        setPictureTarget({ kind: role, seminar: sem });
    };

    const compressImageFileToDataUrl = (file: File): Promise<string> =>
        new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error('Could not read the selected image file.'));
            reader.onload = () => {
                const rawResult = String(reader.result || '');
                if (!rawResult.startsWith('data:image/')) {
                    reject(new Error('Selected file is not a supported image.'));
                    return;
                }
                const img = new Image();
                img.onerror = () => resolve(rawResult);
                img.onload = () => {
                    const maxW = 1280;
                    const scale = img.width > maxW ? maxW / img.width : 1;
                    const w = Math.max(1, Math.round(img.width * scale));
                    const h = Math.max(1, Math.round(img.height * scale));
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    if (!ctx) {
                        resolve(rawResult);
                        return;
                    }
                    ctx.drawImage(img, 0, 0, w, h);
                    resolve(canvas.toDataURL('image/jpeg', 0.85));
                };
                img.src = rawResult;
            };
            reader.readAsDataURL(file);
        });

    const handlePictureFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setPictureError(null);
        try {
            const dataUrl = await compressImageFileToDataUrl(file);
            setPictureDraftUrl(dataUrl);
        } catch (err: any) {
            setPictureError(err?.message || 'Unable to load image file.');
        }
    };

    const handleSavePicture = async (nextUrl: string) => {
        if (!pictureTarget) return;
        setPictureBusy(true);
        setPictureError(null);
        try {
            if (pictureTarget.kind === 'directory') {
                const res = await updateSeminarDirectoryPicture(nextUrl);
                setDirectoryPictureUrl(res.directoryPictureUrl ?? nextUrl);
            } else {
                const targetKind: 'cover' | 'speaker' | 'advisor' =
                    pictureTarget.kind === 'speaker'
                        ? 'speaker'
                        : pictureTarget.kind === 'advisor'
                        ? 'advisor'
                        : 'cover';
                const res = await updateSeminarPicture(pictureTarget.seminar.id, nextUrl, targetKind);
                setSeminars((prev) =>
                    prev.map((item) => {
                        if (item.id !== pictureTarget.seminar.id) return item;
                        if (targetKind === 'speaker') {
                            return { ...item, speakerImageUrl: res.speakerImageUrl ?? nextUrl };
                        }
                        if (targetKind === 'advisor') {
                            return { ...item, advisorImageUrl: res.advisorImageUrl ?? nextUrl };
                        }
                        return { ...item, imageUrl: res.imageUrl ?? nextUrl };
                    })
                );
            }
            setPictureTarget(null);
        } catch (err: any) {
            setPictureError(err?.message || 'Could not save picture.');
        } finally {
            setPictureBusy(false);
        }
    };

    const handleQuickRemoveSeminarPicture = async (sem: PhdSeminar) => {
        try {
            await updateSeminarPicture(sem.id, '', 'cover');
            setSeminars((prev) =>
                prev.map((item) => (item.id === sem.id ? { ...item, imageUrl: '' } : item))
            );
        } catch {
            // silent fallback if transient
        }
    };

    const renderSeminarCard = (sem: PhdSeminar) => {
        const fillPct = Math.min(100, Math.round((sem.seatsBooked / Math.max(1, sem.seatsTotal)) * 100));
        const speakerPhoto =
            sem.speakerImageUrl !== undefined
                ? sem.speakerImageUrl
                : DEFAULT_SEMINAR_SPEAKER_IMAGES[sem.id] || '';
        const advisorPhoto =
            sem.advisorImageUrl !== undefined
                ? sem.advisorImageUrl
                : DEFAULT_SEMINAR_ADVISOR_IMAGES[sem.id] || '';

        return (
            <article key={sem.id} className={`iitrpr-seminar-card ${sem.registered ? 'is-unlocked' : ''}`}>
                <div
                    className={`iitrpr-seminar-card-cover ${sem.imageUrl ? '' : 'is-empty'}`}
                    onClick={(e) => {
                        e.stopPropagation();
                        openSeminarPictureModal(sem);
                    }}
                    title="Keep or change topic picture for this seminar"
                >
                    {sem.imageUrl ? (
                        <>
                            <img
                                src={sem.imageUrl}
                                alt={`${sem.title} — ${sem.topics.join(', ')}`}
                                className="iitrpr-seminar-card-cover-img"
                                referrerPolicy="no-referrer"
                                draggable={false}
                            />
                            <div className="iitrpr-seminar-cover-actions">
                                <button
                                    type="button"
                                    className="iitrpr-cover-chip-btn"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        openSeminarPictureModal(sem);
                                    }}
                                >
                                    Change Picture
                                </button>
                                <button
                                    type="button"
                                    className="iitrpr-cover-chip-btn"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        handleQuickRemoveSeminarPicture(sem);
                                    }}
                                    aria-label={`Remove picture for ${sem.title}`}
                                >
                                    Remove
                                </button>
                            </div>
                        </>
                    ) : (
                        <div className="iitrpr-seminar-cover-empty-inner">
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                                <circle cx="8.5" cy="8.5" r="1.5" />
                                <polyline points="21 15 16 10 5 21" />
                            </svg>
                            <div className="iitrpr-seminar-cover-empty-title">Keep Topic Picture</div>
                            <div className="iitrpr-seminar-cover-empty-sub">
                                {sem.topics.join(' · ')}
                            </div>
                        </div>
                    )}

                    {/* 1/2 Circular Face Portraits (1: Scholar Presenter, 2: Faculty Instructor) overlaid onto cover */}
                    <div className={`iitrpr-seminar-cover-gradient ${sem.imageUrl ? '' : 'is-empty-bar'}`}>
                        <div className="iitrpr-cover-avatars">
                            <button
                                type="button"
                                className="iitrpr-cover-avatar-btn"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    openPortraitPictureModal(sem, 'speaker');
                                }}
                                title={`1/2 · Presenter: ${sem.speaker} (Click to change photo)`}
                                aria-label={`Presenter photo: ${sem.speaker}`}
                            >
                                {speakerPhoto ? (
                                    <img
                                        src={speakerPhoto}
                                        alt={sem.speaker}
                                        className="iitrpr-cover-avatar-img"
                                        referrerPolicy="no-referrer"
                                        draggable={false}
                                    />
                                ) : (
                                    <span className="iitrpr-cover-avatar-fallback">
                                        {getNameInitials(sem.speaker)}
                                    </span>
                                )}
                                <span className="iitrpr-cover-avatar-num" aria-hidden="true">1</span>
                            </button>

                            <button
                                type="button"
                                className="iitrpr-cover-avatar-btn"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    openPortraitPictureModal(sem, 'advisor');
                                }}
                                title={`2/2 · Instructor: ${sem.advisor} (Click to change photo)`}
                                aria-label={`Instructor photo: ${sem.advisor}`}
                            >
                                {advisorPhoto ? (
                                    <img
                                        src={advisorPhoto}
                                        alt={sem.advisor}
                                        className="iitrpr-cover-avatar-img"
                                        referrerPolicy="no-referrer"
                                        draggable={false}
                                    />
                                ) : (
                                    <span className="iitrpr-cover-avatar-fallback">
                                        {getNameInitials(sem.advisor)}
                                    </span>
                                )}
                                <span className="iitrpr-cover-avatar-num" aria-hidden="true">2</span>
                            </button>
                        </div>

                        <div className="iitrpr-seminar-cover-caption">
                            <div className="iitrpr-seminar-cover-people">
                                <span>1 · {sem.speaker}</span>
                                <span className="iitrpr-dot-sep" aria-hidden="true">·</span>
                                <span>2 · {sem.advisor}</span>
                            </div>
                            {sem.imageUrl && (
                                <div className="iitrpr-seminar-cover-topic">
                                    {sem.category} · {sem.topics.slice(0, 2).join(' · ')}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                <div className="iitrpr-seminar-top">
                    <div className={`iitrpr-status-line ${sem.status === 'Live Now' ? 'is-live' : ''}`}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                            <polygon points="23 7 16 12 23 17 23 7" />
                            <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                        </svg>
                        <span>{sem.status.toUpperCase()}</span>
                        <span className="iitrpr-dot-sep" aria-hidden="true">·</span>
                        <span>{sem.date}</span>
                        <span className="iitrpr-dot-sep" aria-hidden="true">·</span>
                        <span>{sem.time}</span>
                    </div>
                    <div className="iitrpr-fee-display">
                        ₹{sem.feeInr}
                    </div>
                </div>

                <h3 className="iitrpr-seminar-title">{sem.title}</h3>

                <div className="iitrpr-speaker-line">
                    <strong>{sem.speaker}</strong>
                    <span className="iitrpr-dot-sep" aria-hidden="true">·</span>
                    <span>{sem.scholarProgram}</span>
                    <span className="iitrpr-dot-sep" aria-hidden="true">·</span>
                    <span>{sem.department}</span>
                    <span className="iitrpr-dot-sep" aria-hidden="true">·</span>
                    <span>Advisor: {sem.advisor}</span>
                </div>

                <p className="iitrpr-seminar-abstract">{sem.abstract}</p>

                <div className="iitrpr-topic-line">
                    {sem.topics.join('  ·  ')}
                </div>

                <div className="iitrpr-seminar-bottom">
                    <div className="iitrpr-seat-wrap">
                        <div className="iitrpr-seat-text">
                            <span>{sem.seatsBooked}/{sem.seatsTotal} online seats</span>
                            <span className="iitrpr-dot-sep" aria-hidden="true">·</span>
                            <span>{sem.duration}</span>
                        </div>
                        <div className="iitrpr-seat-bar">
                            <div className="iitrpr-seat-fill" style={{ width: `${fillPct}%` }} />
                        </div>
                    </div>

                    {sem.registered ? (
                        <div className="iitrpr-action-group">
                            <span className="iitrpr-pass-code">
                                Pass {sem.registration?.entryPassCode}
                            </span>
                            <button
                                type="button"
                                className="iitrpr-btn-primary"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    openOnlineRoom(sem);
                                }}
                            >
                                Enter Online Seminar
                            </button>
                        </div>
                    ) : (
                        <button
                            type="button"
                            className="iitrpr-btn-primary"
                            onClick={(e) => {
                                e.stopPropagation();
                                openCheckout(sem);
                            }}
                        >
                            Pay ₹{sem.feeInr} &amp; Register
                        </button>
                    )}
                </div>
            </article>
        );
    };

    return (
        <div className="iitrpr-public-root">
            {/* PART 1: INTERACTIVE IIT ROPAR LAB, STARTUP, PATENT & CAMPUS WORKBENCH */}
            <section className="iitrpr-section" aria-label="IIT Ropar Interactive Explorer">
                <div className="iitrpr-section-header">
                    <div>
                        <div className="iitrpr-section-kicker">IIT ROPAR · LIVE WORKBENCH</div>
                        <h2 className="iitrpr-section-title">Labs, Startups, Patents &amp; Campus Builds</h2>
                    </div>

                    <div className="iitrpr-workbench-top-actions">
                        <div className="iitrpr-filter-bar" role="tablist" aria-label="Switch IIT Ropar lens">
                            {LENS_OPTIONS.map((opt) => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={activeLens === opt.id}
                                    className={`iitrpr-filter-btn ${activeLens === opt.id ? 'active' : ''}`}
                                    onClick={() => {
                                        setActiveLens(opt.id);
                                        setSelectedShowcaseId('');
                                        setCycleResetTick((t) => t + 1);
                                    }}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>

                        <button
                            type="button"
                            className="iitrpr-btn-secondary"
                            onClick={() => onNavigate && onNavigate({ view: 'professor_directory' })}
                        >
                            Faculty Directory
                        </button>
                    </div>
                </div>

                {loadError && (
                    <div className="iitrpr-error-banner">
                        <span>{loadError}</span>
                        <button type="button" className="iitrpr-btn-secondary" onClick={() => loadAllPublicData(activeEmail)}>
                            Retry
                        </button>
                    </div>
                )}

                {activeShowcaseItem ? (
                    <div
                        className="iitrpr-workbench"
                        onMouseEnter={() => setIsWorkbenchHovered(true)}
                        onMouseLeave={() => setIsWorkbenchHovered(false)}
                    >
                        {/* LEFT: SELECTABLE ACTIVITY RAIL */}
                        <div className="iitrpr-workbench-rail" role="listbox" aria-label="Select IIT Ropar activity">
                            {lensItems.map((item) => {
                                const selected = activeShowcaseItem.id === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        role="option"
                                        aria-selected={selected}
                                        className={`iitrpr-rail-item ${selected ? 'active' : ''}`}
                                        onClick={() => {
                                            setSelectedShowcaseId(item.id);
                                            setCycleResetTick((t) => t + 1);
                                        }}
                                    >
                                        <div className="iitrpr-rail-top">
                                            <span className="iitrpr-mono-idx">{item.code}</span>
                                            <span className="iitrpr-rail-metric">{item.metric}</span>
                                        </div>
                                        <div className="iitrpr-rail-title">{item.title}</div>
                                        <div className="iitrpr-rail-sub">{item.subtitle}</div>
                                    </button>
                                );
                            })}
                        </div>

                        {/* RIGHT: INTERACTIVE SPOTLIGHT WORKBENCH */}
                        <article className="iitrpr-workbench-detail">
                            {!isWorkbenchHovered && !isSeminarsModalOpen && !checkoutSeminar && !activeRoomSeminar && (
                                <div className="iitrpr-lens-progress-track" aria-hidden="true">
                                    <div
                                        key={`${activeLens}-${cycleResetTick}`}
                                        className="iitrpr-lens-progress-fill"
                                        style={{ animationDuration: `${LENS_CYCLE_MS}ms` }}
                                    />
                                </div>
                            )}
                            <div className="iitrpr-detail-visual">
                                <img
                                    src={CAMPUS_HERO_SRC}
                                    alt={activeShowcaseItem.title}
                                    className="iitrpr-detail-img"
                                    referrerPolicy="no-referrer"
                                    draggable={false}
                                />
                                <div className="iitrpr-detail-overlay">
                                    <div className="iitrpr-detail-code-row">
                                        <span>{activeShowcaseItem.code}</span>
                                        <span className="iitrpr-dot-sep" aria-hidden="true">·</span>
                                        <span>{activeShowcaseItem.departmentLabel}</span>
                                    </div>
                                    <h3 className="iitrpr-detail-title">{activeShowcaseItem.title}</h3>
                                    <div className="iitrpr-detail-sub">{activeShowcaseItem.subtitle}</div>
                                </div>
                            </div>

                            <div className="iitrpr-detail-body">
                                <p className="iitrpr-detail-desc">{activeShowcaseItem.description}</p>

                                <div className="iitrpr-detail-specs">
                                    <div className="iitrpr-spec-block">
                                        <div className="iitrpr-receipt-label">INSTRUMENTATION &amp; STACK</div>
                                        <div className="iitrpr-spec-value">
                                            {activeShowcaseItem.equipmentOrStack.join('  ·  ')}
                                        </div>
                                    </div>
                                    <div className="iitrpr-spec-block">
                                        <div className="iitrpr-receipt-label">STUDENT &amp; VISITOR ENGAGEMENT</div>
                                        <div className="iitrpr-spec-value">
                                            {activeShowcaseItem.engagementPath}
                                        </div>
                                    </div>
                                </div>

                                <div className="iitrpr-detail-footer">
                                    <div className="iitrpr-detail-metric-line">
                                        Impact Signal: <strong className="iitrpr-mono">{activeShowcaseItem.metric}</strong>
                                    </div>
                                    <div className="iitrpr-action-group">
                                        <button
                                            type="button"
                                            className="iitrpr-btn-secondary"
                                            onClick={() => onNavigate && onNavigate({ view: 'department', id: activeShowcaseItem.departmentId })}
                                        >
                                            Open {activeShowcaseItem.departmentLabel}
                                        </button>
                                        <button
                                            type="button"
                                            className="iitrpr-btn-primary"
                                            onClick={scrollToSeminars}
                                        >
                                            Join PhD Seminars ↓
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </article>
                    </div>
                ) : (
                    !loading && <div className="iitrpr-empty-box">No campus items available for this lens.</div>
                )}
            </section>

            {/* PART 2: PHD STUDENT SEMINARS — NORMAL VIEW SHOWS ONLY LIVE ONGOING SEMINARS; CLICKING ANY PART OPENS FULL DIRECTORY POPUP */}
            <section
                ref={seminarsSectionRef}
                className="iitrpr-section iitrpr-seminar-section-clickable"
                aria-label="PhD Student Public Seminars — click to open full schedule"
                role="button"
                tabIndex={0}
                onClick={() => openSeminarsModal('All Seminars')}
                onKeyDown={(e) => {
                    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        openSeminarsModal('All Seminars');
                    }
                }}
            >
                <div className="iitrpr-seminar-banner">
                    <div className="iitrpr-seminar-banner-copy">
                        <div className="iitrpr-section-kicker">LIVE DOCTORAL COLLOQUIA · ONLINE MODE</div>
                        <h2 className="iitrpr-section-title">PhD Research Seminars</h2>
                        <p className="iitrpr-seminar-lead">
                            Showing live ongoing doctoral seminars happening right now at IIT Ropar. Pay a nominal fee to enter
                            in online mode, or click anywhere here to view all seminars, upcoming sessions, and your registered passes.
                        </p>
                        <div className="iitrpr-seminar-perks">
                            <span>Instant Online Room Access</span>
                            <span className="iitrpr-dot-sep" aria-hidden="true">·</span>
                            <span>Interactive Slide Deck &amp; Notes</span>
                            <span className="iitrpr-dot-sep" aria-hidden="true">·</span>
                            <span>Live Q&amp;A with PhD Speaker</span>
                            {registeredCount > 0 && (
                                <>
                                    <span className="iitrpr-dot-sep" aria-hidden="true">·</span>
                                    <strong className="iitrpr-accent-text">{registeredCount} Active Pass{registeredCount > 1 ? 'es' : ''} Unlocked</strong>
                                </>
                            )}
                        </div>
                    </div>

                    <div className="iitrpr-seminar-banner-thumb">
                        <img
                            src={directoryPictureUrl || SEMINAR_STAGE_SRC}
                            alt="IIT Ropar Hybrid Research Seminar Auditorium"
                            className="iitrpr-seminar-banner-img"
                            referrerPolicy="no-referrer"
                            draggable={false}
                        />
                    </div>
                </div>

                {loading && seminars.length === 0 ? (
                    <div className="iitrpr-empty-box">Loading live IIT Ropar PhD seminars...</div>
                ) : liveSeminars.length === 0 ? (
                    <div className="iitrpr-empty-box">
                        <span>No seminar is live right now. Click anywhere in this section to browse upcoming sessions.</span>
                    </div>
                ) : (
                    <div className="iitrpr-seminar-grid">
                        {liveSeminars.map(renderSeminarCard)}
                    </div>
                )}
            </section>

            {/* POPUP WINDOW: ALL SEMINARS / LIVE NOW / UPCOMING / MY REGISTERED (LIKE ANNOUNCEMENTS & NEWS) */}
            {isSeminarsModalOpen && (
                <div
                    className="certificates-modal-overlay"
                    role="dialog"
                    aria-modal="true"
                    aria-label="PhD Research Seminars Schedule"
                    onClick={() => setIsSeminarsModalOpen(false)}
                >
                    <div className="certificates-modal-content iitrpr-seminars-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="cert-header-sticky">
                            <div className="iitrpr-seminars-modal-top">
                                <div className="iitrpr-seminars-modal-brand">
                                    <button
                                        type="button"
                                        className="iitrpr-dir-pic-btn"
                                        onClick={openDirectoryPictureModal}
                                        title="Keep or change colloquia directory picture"
                                    >
                                        {directoryPictureUrl ? (
                                            <img
                                                src={directoryPictureUrl}
                                                alt="PhD Research Seminars Cover"
                                                className="iitrpr-dir-pic-img"
                                                referrerPolicy="no-referrer"
                                                draggable={false}
                                            />
                                        ) : (
                                            <span className="iitrpr-dir-pic-placeholder">+ Picture</span>
                                        )}
                                        <span className="iitrpr-dir-pic-badge">
                                            {directoryPictureUrl ? 'Edit' : 'Keep'}
                                        </span>
                                    </button>
                                    <div>
                                        <div className="iitrpr-section-kicker">IIT ROPAR · FULL COLLOQUIA DIRECTORY</div>
                                        <h2 style={{ margin: '0.2rem 0 0' }}>PhD Research Seminars</h2>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    className="close-btn"
                                    onClick={() => setIsSeminarsModalOpen(false)}
                                    style={{ fontSize: '1.5rem' }}
                                    aria-label="Close seminars popup"
                                >
                                    &times;
                                </button>
                            </div>

                            <div className="iitrpr-seminar-controls" style={{ marginTop: '0.85rem' }}>
                                <div className="iitrpr-filter-bar" role="tablist" aria-label="Filter seminars">
                                    {SEMINAR_FILTERS.map((flt) => (
                                        <button
                                            key={flt}
                                            type="button"
                                            role="tab"
                                            aria-selected={seminarFilter === flt}
                                            className={`iitrpr-filter-btn ${seminarFilter === flt ? 'active' : ''}`}
                                            onClick={() => setSeminarFilter(flt)}
                                        >
                                            {flt === 'My Registered' ? `My Registered (${registeredCount})` : flt}
                                        </button>
                                    ))}
                                </div>

                                <div className="iitrpr-search-wrap">
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="iitrpr-search-icon">
                                        <circle cx="11" cy="11" r="8" />
                                        <path d="m21 21-4.3-4.3" />
                                    </svg>
                                    <input
                                        type="text"
                                        className="iitrpr-search-input"
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        placeholder="Search topic, PhD scholar, or department..."
                                        aria-label="Search PhD seminars"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="iitrpr-seminars-modal-body">
                            {loading && seminars.length === 0 ? (
                                <div className="iitrpr-empty-box">Loading IIT Ropar PhD seminar schedule...</div>
                            ) : filteredSeminars.length === 0 ? (
                                <div className="iitrpr-empty-box">
                                    No seminars match your current filter.
                                    {seminarFilter === 'My Registered' && ' Register for a seminar using a nominal fee to unlock online mode.'}
                                </div>
                            ) : (
                                <div className="iitrpr-seminar-grid">
                                    {filteredSeminars.map(renderSeminarCard)}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 1: NOMINAL FEE PAYMENT & ONLINE ENTRY PASS CHECKOUT */}
            {checkoutSeminar && (
                <div className="modal-overlay iitrpr-top-modal-overlay" role="dialog" aria-modal="true" aria-label="Seminar Nominal Fee Payment" onClick={() => setCheckoutSeminar(null)}>
                    <div className="modal-content iitrpr-modal-shell" onClick={(e) => e.stopPropagation()}>
                        <div className="iitrpr-modal-header">
                            <div>
                                <div className="iitrpr-section-kicker">ONLINE COLLOQUIUM REGISTRATION</div>
                                <h3 className="iitrpr-modal-heading">
                                    {completedReceipt ? 'Entry Pass Unlocked' : 'Nominal Fee Checkout'}
                                </h3>
                            </div>
                            <button type="button" className="iitrpr-close-x" onClick={() => setCheckoutSeminar(null)} aria-label="Close modal">
                                ×
                            </button>
                        </div>

                        {completedReceipt ? (
                            <div className="iitrpr-receipt-box">
                                <div className="iitrpr-receipt-title">{checkoutSeminar.title}</div>
                                <div className="iitrpr-speaker-line" style={{ marginBottom: '1rem' }}>
                                    {checkoutSeminar.speaker} · {checkoutSeminar.date} · {checkoutSeminar.time}
                                </div>

                                <div className="iitrpr-receipt-grid">
                                    <div>
                                        <div className="iitrpr-receipt-label">ENTRY PASS CODE</div>
                                        <div className="iitrpr-receipt-val iitrpr-mono">{completedReceipt.entryPassCode}</div>
                                    </div>
                                    <div>
                                        <div className="iitrpr-receipt-label">TRANSACTION ID</div>
                                        <div className="iitrpr-receipt-val iitrpr-mono">{completedReceipt.transactionId}</div>
                                    </div>
                                    <div>
                                        <div className="iitrpr-receipt-label">ATTENDEE</div>
                                        <div className="iitrpr-receipt-val">{completedReceipt.attendeeName}</div>
                                    </div>
                                    <div>
                                        <div className="iitrpr-receipt-label">NOMINAL FEE PAID</div>
                                        <div className="iitrpr-receipt-val iitrpr-mono">₹{completedReceipt.feeInr} ({completedReceipt.paymentMethod.toUpperCase()})</div>
                                    </div>
                                </div>

                                <div className="iitrpr-modal-actions">
                                    <button type="button" className="iitrpr-btn-secondary" onClick={() => setCheckoutSeminar(null)}>
                                        Close
                                    </button>
                                    <button type="button" className="iitrpr-btn-primary" onClick={handleEnterAfterPay}>
                                        Enter Online Seminar Now
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <form onSubmit={handlePaySubmit} className="iitrpr-checkout-form">
                                <div className="iitrpr-checkout-summary">
                                    <div className="iitrpr-checkout-sem-title">{checkoutSeminar.title}</div>
                                    <div className="iitrpr-speaker-line">
                                        {checkoutSeminar.speaker} · {checkoutSeminar.department} · {checkoutSeminar.date} · {checkoutSeminar.time}
                                    </div>
                                    <div className="iitrpr-fee-breakdown">
                                        <span>Online Colloquium Entry + Slide Deck + Live Q&amp;A</span>
                                        <strong className="iitrpr-mono">₹{checkoutSeminar.feeInr}.00</strong>
                                    </div>
                                </div>

                                <div className="iitrpr-form-row">
                                    <label className="iitrpr-field">
                                        <span>Full Name</span>
                                        <input
                                            type="text"
                                            value={attendeeName}
                                            onChange={(e) => setAttendeeName(e.target.value)}
                                            placeholder="Your full name"
                                            required
                                        />
                                    </label>
                                    <label className="iitrpr-field">
                                        <span>Email (for Online Pass)</span>
                                        <input
                                            type="email"
                                            value={attendeeEmail}
                                            onChange={(e) => setAttendeeEmail(e.target.value)}
                                            placeholder="you@iitrpr.ac.in"
                                            required
                                        />
                                    </label>
                                </div>

                                <div className="iitrpr-field">
                                    <span>Select Payment Mode</span>
                                    <div className="iitrpr-pay-methods">
                                        <button
                                            type="button"
                                            className={`iitrpr-pay-method-btn ${paymentMethod === 'upi' ? 'active' : ''}`}
                                            onClick={() => {
                                                setPaymentMethod('upi');
                                                setPaymentReference(attendeeEmail.includes('@') ? `${attendeeEmail.split('@')[0]}@okaxis` : 'scholar@okaxis');
                                            }}
                                        >
                                            UPI (GPay / PhonePe)
                                        </button>
                                        <button
                                            type="button"
                                            className={`iitrpr-pay-method-btn ${paymentMethod === 'card' ? 'active' : ''}`}
                                            onClick={() => {
                                                setPaymentMethod('card');
                                                setPaymentReference('RuPay / Visa ending 4242');
                                            }}
                                        >
                                            Debit / Credit Card
                                        </button>
                                        <button
                                            type="button"
                                            className={`iitrpr-pay-method-btn ${paymentMethod === 'netbanking' ? 'active' : ''}`}
                                            onClick={() => {
                                                setPaymentMethod('netbanking');
                                                setPaymentReference('SBI Scholar NetBanking');
                                            }}
                                        >
                                            NetBanking
                                        </button>
                                    </div>
                                </div>

                                <label className="iitrpr-field">
                                    <span>
                                        {paymentMethod === 'upi'
                                            ? 'UPI ID'
                                            : paymentMethod === 'card'
                                            ? 'Card Holder / Reference Label (no CVV stored)'
                                            : 'Bank Reference'}
                                    </span>
                                    <input
                                        type="text"
                                        value={paymentReference}
                                        onChange={(e) => setPaymentReference(e.target.value)}
                                        placeholder={paymentMethod === 'upi' ? 'name@okaxis' : 'Reference label'}
                                        required
                                    />
                                </label>

                                {checkoutError && <div className="iitrpr-form-error">{checkoutError}</div>}

                                <div className="iitrpr-modal-actions">
                                    <button type="button" className="iitrpr-btn-secondary" onClick={() => setCheckoutSeminar(null)}>
                                        Cancel
                                    </button>
                                    <button type="submit" className="iitrpr-btn-primary" disabled={checkoutLoading}>
                                        {checkoutLoading ? 'Confirming Fee...' : `Pay ₹${checkoutSeminar.feeInr} & Unlock Online Mode`}
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            )}

            {/* MODAL 2: ONLINE SEMINAR MODE ROOM */}
            {activeRoomSeminar && (
                <div className="modal-overlay iitrpr-top-modal-overlay" role="dialog" aria-modal="true" aria-label="Online Seminar Room" onClick={() => setActiveRoomSeminar(null)}>
                    <div className="modal-content iitrpr-room-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="iitrpr-room-header">
                            <div>
                                <div className="iitrpr-room-status-line">
                                    <span>ONLINE SEMINAR MODE</span>
                                    <span className="iitrpr-dot-sep" aria-hidden="true">·</span>
                                    <span>{activeRoomSeminar.department}</span>
                                    <span className="iitrpr-dot-sep" aria-hidden="true">·</span>
                                    <span className="iitrpr-mono">Pass: {activeRoomSeminar.registration?.entryPassCode}</span>
                                </div>
                                <h3 className="iitrpr-room-title">{activeRoomSeminar.title}</h3>
                            </div>
                            <button type="button" className="iitrpr-close-x" onClick={() => setActiveRoomSeminar(null)} aria-label="Leave online seminar">
                                ×
                            </button>
                        </div>

                        <div className="iitrpr-room-body">
                            {/* LEFT: PRESENTATION STAGE & CONTROLS */}
                            <div className="iitrpr-room-stage-col">
                                <div className="iitrpr-stage-screen">
                                    <img
                                        src={SEMINAR_STAGE_SRC}
                                        alt="Seminar Auditorium Stage"
                                        className="iitrpr-stage-backdrop"
                                        referrerPolicy="no-referrer"
                                        draggable={false}
                                    />
                                    <div className="iitrpr-stage-overlay">
                                        <div className="iitrpr-stage-topbar">
                                            <span>
                                                {activeRoomSeminar.status === 'Live Now' ? 'LIVE BROADCAST' : 'PRE-SESSION DECK'} · {activeRoomSeminar.speaker}
                                            </span>
                                            <span className="iitrpr-mono">
                                                Slide {slideIdx + 1} / {Math.max(1, activeRoomSeminar.slides.length)}
                                            </span>
                                        </div>

                                        {activeRoomSeminar.slides[slideIdx] ? (
                                            <div className="iitrpr-slide-deck">
                                                <h4 className="iitrpr-slide-title">
                                                    {activeRoomSeminar.slides[slideIdx].title}
                                                </h4>
                                                <ul className="iitrpr-slide-points">
                                                    {activeRoomSeminar.slides[slideIdx].points.map((pt, pIdx) => (
                                                        <li key={pIdx}>{pt}</li>
                                                    ))}
                                                </ul>
                                                <div className="iitrpr-slide-highlight">
                                                    {activeRoomSeminar.slides[slideIdx].highlight}
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="iitrpr-slide-deck">
                                                <h4 className="iitrpr-slide-title">{activeRoomSeminar.title}</h4>
                                                <p>{activeRoomSeminar.abstract}</p>
                                            </div>
                                        )}

                                        {captionsOn && (
                                            <div className="iitrpr-live-captions">
                                                Live Transcript: &ldquo;{activeRoomSeminar.speaker}&rdquo; — walking through {activeRoomSeminar.slides[slideIdx]?.title || 'key methodology and experimental results'}.
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="iitrpr-stage-toolbar">
                                    <div className="iitrpr-toolbar-group">
                                        <button
                                            type="button"
                                            className="iitrpr-tool-btn"
                                            disabled={slideIdx <= 0}
                                            onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
                                        >
                                            Prev Slide
                                        </button>
                                        <button
                                            type="button"
                                            className="iitrpr-tool-btn"
                                            disabled={slideIdx >= activeRoomSeminar.slides.length - 1}
                                            onClick={() => setSlideIdx((i) => Math.min(activeRoomSeminar.slides.length - 1, i + 1))}
                                        >
                                            Next Slide
                                        </button>
                                    </div>

                                    <div className="iitrpr-toolbar-group">
                                        <button
                                            type="button"
                                            className={`iitrpr-tool-btn ${audioOn ? 'active' : ''}`}
                                            onClick={() => setAudioOn((v) => !v)}
                                        >
                                            Audio: {audioOn ? 'On' : 'Muted'}
                                        </button>
                                        <button
                                            type="button"
                                            className={`iitrpr-tool-btn ${captionsOn ? 'active' : ''}`}
                                            onClick={() => setCaptionsOn((v) => !v)}
                                        >
                                            Captions: {captionsOn ? 'On' : 'Off'}
                                        </button>
                                        <button
                                            type="button"
                                            className={`iitrpr-tool-btn ${handRaised ? 'active' : ''}`}
                                            onClick={() => setHandRaised((v) => !v)}
                                        >
                                            {handRaised ? 'Hand Raised' : 'Raise Hand'}
                                        </button>
                                        <button
                                            type="button"
                                            className="iitrpr-tool-btn"
                                            onClick={() => handleDownloadNotes(activeRoomSeminar)}
                                        >
                                            Download Notes
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* RIGHT: SPEAKER BRIEF & LIVE Q&A */}
                            <aside className="iitrpr-room-qa-col">
                                <div className="iitrpr-qa-speaker-box">
                                    <div className="iitrpr-receipt-label">PRESENTER &amp; RESEARCH GROUP</div>
                                    <div className="iitrpr-qa-speaker-name">{activeRoomSeminar.speaker}</div>
                                    <div className="iitrpr-speaker-line">
                                        {activeRoomSeminar.scholarProgram} · Advisor: {activeRoomSeminar.advisor}
                                    </div>
                                    <p className="iitrpr-qa-abstract">{activeRoomSeminar.abstract}</p>
                                </div>

                                <div className="iitrpr-qa-feed-wrap">
                                    <div className="iitrpr-qa-header">
                                        <span>Live Colloquium Q&amp;A</span>
                                        <span className="iitrpr-mono">{activeRoomSeminar.questions.length} questions</span>
                                    </div>

                                    <div className="iitrpr-qa-list">
                                        {activeRoomSeminar.questions.length === 0 ? (
                                            <div className="iitrpr-qa-empty">
                                                No questions posted yet. Ask the PhD speaker a technical question below.
                                            </div>
                                        ) : (
                                            activeRoomSeminar.questions.map((q) => (
                                                <div key={q.id} className="iitrpr-qa-item">
                                                    <div className="iitrpr-qa-item-meta">
                                                        <strong>{q.author}</strong>
                                                        <span className="iitrpr-dot-sep" aria-hidden="true">·</span>
                                                        <span>{q.role}</span>
                                                        <span className="iitrpr-dot-sep" aria-hidden="true">·</span>
                                                        <span>{q.createdAt}</span>
                                                    </div>
                                                    <p className="iitrpr-qa-item-text">{q.text}</p>
                                                </div>
                                            ))
                                        )}
                                    </div>

                                    <form onSubmit={handleQuestionSubmit} className="iitrpr-qa-form">
                                        <input
                                            type="text"
                                            value={questionInput}
                                            onChange={(e) => setQuestionInput(e.target.value)}
                                            placeholder="Ask the scholar a technical question..."
                                            maxLength={400}
                                        />
                                        <button type="submit" className="iitrpr-btn-primary" disabled={questionBusy}>
                                            {questionBusy ? 'Posting...' : 'Ask'}
                                        </button>
                                    </form>
                                    {questionError && <div className="iitrpr-form-error">{questionError}</div>}
                                </div>
                            </aside>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 3: KEEP / UPLOAD SEMINAR OR DIRECTORY PICTURE */}
            {pictureTarget && (
                <div
                    className="modal-overlay iitrpr-top-modal-overlay"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Keep Seminar Picture"
                    onClick={() => !pictureBusy && setPictureTarget(null)}
                >
                    <div className="modal-content iitrpr-modal-shell" onClick={(e) => e.stopPropagation()}>
                        <div className="iitrpr-modal-header">
                            <div>
                                <div className="iitrpr-section-kicker">
                                    {pictureTarget.kind === 'directory'
                                        ? 'COLLOQUIA DIRECTORY COVER'
                                        : pictureTarget.kind === 'speaker'
                                        ? '1/2 · PRESENTER FACE PORTRAIT'
                                        : pictureTarget.kind === 'advisor'
                                        ? '2/2 · INSTRUCTOR FACE PORTRAIT'
                                        : 'SEMINAR COVER PICTURE'}
                                </div>
                                <h3 className="iitrpr-modal-heading">
                                    {pictureTarget.kind === 'directory'
                                        ? 'Keep Directory Picture'
                                        : pictureTarget.kind === 'speaker'
                                        ? `Keep Portrait · ${pictureTarget.seminar.speaker}`
                                        : pictureTarget.kind === 'advisor'
                                        ? `Keep Portrait · ${pictureTarget.seminar.advisor}`
                                        : 'Keep Picture for Seminar'}
                                </h3>
                            </div>
                            <button
                                type="button"
                                className="iitrpr-close-x"
                                onClick={() => !pictureBusy && setPictureTarget(null)}
                                aria-label="Close picture modal"
                            >
                                ×
                            </button>
                        </div>

                        {pictureTarget.kind !== 'directory' && (
                            <div className="iitrpr-speaker-line" style={{ marginBottom: '0.85rem' }}>
                                <strong>{pictureTarget.seminar.title}</strong>
                                <span className="iitrpr-dot-sep" aria-hidden="true">·</span>
                                <span>
                                    {pictureTarget.kind === 'advisor'
                                        ? `Advisor: ${pictureTarget.seminar.advisor}`
                                        : pictureTarget.seminar.speaker}
                                </span>
                            </div>
                        )}

                        <div
                            className={`iitrpr-pic-preview-box ${
                                pictureTarget.kind === 'speaker' || pictureTarget.kind === 'advisor' ? 'is-portrait' : ''
                            }`}
                        >
                            {pictureDraftUrl.trim() ? (
                                <img
                                    src={pictureDraftUrl.trim()}
                                    alt="Selected preview"
                                    className={`iitrpr-pic-preview-img ${
                                        pictureTarget.kind === 'speaker' || pictureTarget.kind === 'advisor' ? 'is-portrait' : ''
                                    }`}
                                    referrerPolicy="no-referrer"
                                    draggable={false}
                                />
                            ) : (
                                <div className="iitrpr-pic-preview-empty">
                                    No picture selected yet. Upload an image from your device or paste an image URL below.
                                </div>
                            )}
                        </div>

                        <div className="iitrpr-checkout-form" style={{ marginTop: '0.9rem' }}>
                            <div className="iitrpr-pic-upload-row">
                                <input
                                    ref={pictureFileInputRef}
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp,image/gif"
                                    onChange={handlePictureFileChange}
                                    style={{ display: 'none' }}
                                />
                                <button
                                    type="button"
                                    className="iitrpr-btn-secondary"
                                    onClick={() => pictureFileInputRef.current?.click()}
                                >
                                    Upload Image from Device
                                </button>
                                {pictureTarget.kind === 'directory' ? (
                                    <button
                                        type="button"
                                        className="iitrpr-btn-secondary"
                                        onClick={() => setPictureDraftUrl(SEMINAR_STAGE_SRC)}
                                    >
                                        Use IIT Ropar Auditorium
                                    </button>
                                ) : pictureTarget.kind === 'speaker' ? (
                                    DEFAULT_SEMINAR_SPEAKER_IMAGES[pictureTarget.seminar.id] && (
                                        <button
                                            type="button"
                                            className="iitrpr-btn-secondary"
                                            onClick={() =>
                                                setPictureDraftUrl(
                                                    DEFAULT_SEMINAR_SPEAKER_IMAGES[pictureTarget.seminar.id]
                                                )
                                            }
                                        >
                                            Use Default Presenter Photo
                                        </button>
                                    )
                                ) : pictureTarget.kind === 'advisor' ? (
                                    DEFAULT_SEMINAR_ADVISOR_IMAGES[pictureTarget.seminar.id] && (
                                        <button
                                            type="button"
                                            className="iitrpr-btn-secondary"
                                            onClick={() =>
                                                setPictureDraftUrl(
                                                    DEFAULT_SEMINAR_ADVISOR_IMAGES[pictureTarget.seminar.id]
                                                )
                                            }
                                        >
                                            Use Default Instructor Photo
                                        </button>
                                    )
                                ) : (
                                    DEFAULT_SEMINAR_TOPIC_IMAGES[pictureTarget.seminar.id] && (
                                        <button
                                            type="button"
                                            className="iitrpr-btn-secondary"
                                            onClick={() =>
                                                setPictureDraftUrl(
                                                    DEFAULT_SEMINAR_TOPIC_IMAGES[pictureTarget.seminar.id]
                                                )
                                            }
                                        >
                                            Use Default Topic Visual
                                        </button>
                                    )
                                )}
                            </div>

                            <label className="iitrpr-field">
                                <span>Or Paste Image URL</span>
                                <input
                                    type="text"
                                    value={pictureDraftUrl.startsWith('data:image/') ? '' : pictureDraftUrl}
                                    onChange={(e) => setPictureDraftUrl(e.target.value)}
                                    placeholder={pictureDraftUrl.startsWith('data:image/') ? 'Uploaded image selected (paste a URL to replace)' : 'https://example.com/seminar-poster.jpg'}
                                />
                            </label>

                            {pictureError && <div className="iitrpr-form-error">{pictureError}</div>}

                            <div className="iitrpr-modal-actions">
                                {pictureDraftUrl.trim() && (
                                    <button
                                        type="button"
                                        className="iitrpr-btn-secondary"
                                        disabled={pictureBusy}
                                        onClick={() => handleSavePicture('')}
                                    >
                                        Remove Picture
                                    </button>
                                )}
                                <button
                                    type="button"
                                    className="iitrpr-btn-secondary"
                                    disabled={pictureBusy}
                                    onClick={() => setPictureTarget(null)}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    className="iitrpr-btn-primary"
                                    disabled={pictureBusy}
                                    onClick={() => handleSavePicture(pictureDraftUrl.trim())}
                                >
                                    {pictureBusy ? 'Saving...' : 'Save Picture'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
