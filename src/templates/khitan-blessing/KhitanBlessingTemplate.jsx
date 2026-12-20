// src/templates/khitan-blessing/KhitanBlessingTemplate.jsx
import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useSearchParams } from 'react-router-dom';
import './KhitanBlessingTemplate.css';

const DEFAULT_CHILD_PHOTO = 'https://images.unsplash.com/photo-1544126592-807ade215a0b?auto=format&fit=crop&w=600&q=80';
const DEFAULT_KHITAN_PHOTOS = [
  'https://images.unsplash.com/photo-1544126592-807ade215a0b?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1519689680058-324335c77eba?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1555252333-9f8e92e65df9?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1510154221590-ff63e90a136f?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1502086223501-7ea6ecd79368?auto=format&fit=crop&w=600&q=80'
];

const DEFAULT_MUSIC = 'https://cdn.pixabay.com/download/audio/2022/05/27/audio_1808fbf07a.mp3';

export default function KhitanBlessingTemplate({ data: customData, isPreview = false }) {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const guestParam = searchParams.get('to');

  const [isOpen, setIsOpen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [selectedImg, setSelectedImg] = useState(null);
  const [apiData, setApiData] = useState(null);
  const [invId, setInvId] = useState(null);
  const [wishes, setWishes] = useState([]);

  const [rsvpName, setRsvpName] = useState('');
  const [rsvpAttend, setRsvpAttend] = useState('1');
  const [rsvpMsg, setRsvpMsg] = useState('');

  const audioRef = useRef(null);

  useEffect(() => {
    if (customData) return;
    if (!slug || slug === 'demo' || slug === 'preview') return;

    fetch(`/api/invitations/${slug}`)
      .then(r => r.json())
      .then(res => {
        if (res.success && res.data) {
          const inv = res.data;
          setInvId(inv.id);

          const groom = inv.bride_groom?.find(p => p.type === 'groom') || inv.bride_groom?.[0] || {};
          const bride = inv.bride_groom?.find(p => p.type === 'bride') || inv.bride_groom?.[1] || {};

          const childFullName = groom.full_name || inv.groom_name || inv.groomName || inv.title || 'Muhammad Haneen';
          const childNickname = groom.nickname || childFullName.trim().split(' ')[0] || 'Haneen';

          const fatherName = groom.father_name || bride.father_name || inv.father_name || inv.fatherName || 'Bpk. Ahmad';
          const motherName = groom.mother_name || bride.mother_name || inv.mother_name || inv.motherName || 'Ibu Fatimah';

          const cachedAkadStr = sessionStorage.getItem(`draft_akad_${slug}`);
          let cachedAkad = null;
          if (cachedAkadStr) {
            try { cachedAkad = JSON.parse(cachedAkadStr); } catch (e) {}
          }

          const cachedGiftStr = sessionStorage.getItem(`draft_gift_${slug}`);
          let cachedGift = null;
          if (cachedGiftStr) {
            try { cachedGift = JSON.parse(cachedGiftStr); } catch (e) {}
          }

          const rawSchedules = inv.schedules?.length > 0 ? inv.schedules.slice(0, 1) : [];
          let formattedSchedules = rawSchedules.map(s => {
            const addr = s.event_address || s.address || s.location || inv.event_address || cachedAkad?.event_address || 'Kediaman Bpk. Ahmad, Jakarta';
            const maps = s.google_map_link || s.google_maps_link || inv.google_map_link || cachedAkad?.google_map_link || 'https://maps.google.com';

            return {
              event_name: 'Tasyakuran Khitanan',
              event_date: s.event_date ? (s.event_date.includes('-') ? new Date(s.event_date).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : s.event_date) : (cachedAkad?.event_date || 'Minggu, 15 Maret 2026'),
              start_time: s.start_time || cachedAkad?.start_time || '09:00',
              end_time: s.end_time || 'Selesai',
              event_address: addr,
              google_map_link: maps,
            };
          });

          if (formattedSchedules.length === 0) {
            formattedSchedules = [{
              event_name: 'Tasyakuran Khitanan',
              event_date: cachedAkad?.event_date || 'Minggu, 15 Maret 2026',
              start_time: cachedAkad?.start_time || '09:00',
              end_time: 'Selesai',
              event_address: cachedAkad?.event_address || 'Kediaman Bpk. Ahmad, Jakarta',
              google_map_link: cachedAkad?.google_map_link || 'https://maps.google.com',
            }];
          }

          const savedFooterQuote = inv.blessings?.find(b => b.type === 'footer_quote');
          const footerQuoteContent = savedFooterQuote?.content || `Semoga menjadi anak yang soleh, berbakti kepada kedua orang tua, agama, bangsa dan negara. Aamiin.`;

          const rawComments = inv.comments || inv.wishes || inv.guestbook || [];
          if (rawComments.length > 0) {
            setWishes(rawComments.map(c => ({
              name: c.guest_name || c.name || 'Tamu',
              msg: c.message || c.msg || ''
            })));
          }

          const galleryPhotos = Array.isArray(inv.moments)
            ? inv.moments.filter(m => m?.photo_url)
            : [];

          const giftObj = inv.gifts?.[0] || {};
          const giftTitle = giftObj.title || cachedGift?.title || "Hadiah & Amplop Digital";
          const giftMessage = giftObj.message || cachedGift?.message || "Bagi keluarga dan sahabat yang ingin memberikan kado / hadiah untuk ananda, dapat disalurkan melalui rekening di bawah ini.";
          const shippingAddress = giftObj.shipping_address || cachedGift?.shipping_address || "";

          let bankList = [];
          if (giftObj.bank_accounts && giftObj.bank_accounts.length > 0) {
            bankList = giftObj.bank_accounts.map(b => ({
              bank_name: b.bank_name,
              account_number: b.account_number,
              account_name: b.account_holder || b.account_name
            }));
          } else if (cachedGift?.bank_accounts && cachedGift.bank_accounts.length > 0) {
            bankList = cachedGift.bank_accounts.map(b => ({
              bank_name: b.bank_name,
              account_number: b.account_number,
              account_name: b.account_holder || b.account_name
            }));
          } else if (inv.gifts && inv.gifts.length > 0) {
            bankList = inv.gifts.filter(g => g.bank_name).map(g => ({
              bank_name: g.bank_name,
              account_number: g.account_number,
              account_name: g.account_holder || g.account_name
            }));
          }

          if (bankList.length === 0 && !shippingAddress && (isPreview || slug === 'demo')) {
            bankList = [
              { bank_name: 'BCA', account_number: '7820491823', account_name: fatherName }
            ];
          }

          const rawChildPhoto = groom.photo_url || "";
          const childPhotoUrl = rawChildPhoto
            ? (rawChildPhoto.startsWith('http') || rawChildPhoto.startsWith('/') ? rawChildPhoto : `/${rawChildPhoto}`)
            : DEFAULT_CHILD_PHOTO;

          const formatted = {
            id: inv.id,
            child: {
              full_name: childFullName,
              nickname: childNickname,
              father_name: fatherName,
              mother_name: motherName,
              photo_url: childPhotoUrl,
            },
            schedules: formattedSchedules,
            hadith: inv.quotes?.[0] || {
              content: '“الْفِطْرَةُ خَمْسٌ: الْخِتَانُ وَالاِسْتِحْدَادُ وَقَصُّ الشَّارِبِ وَقَلْمُ الأَظْفَارِ وَنَتْفُ الإِبْطِ”',
              translation: 'Fitrah itu ada lima: khitan, mencukur bulu kemaluan, memotong kumis, memotong kuku, dan mencabut bulu ketiak.',
              source: '(HR. Bukhari no. 5889 & Muslim no. 257)'
            },
            blessing: inv.blessings?.find(b => b.type === 'prayer') || {
              content: 'Dengan memohon rahmat dan ridho Allah Subhanahu Wa Ta’ala, kami mengundang Bapak/Ibu/Saudara/i untuk menghadiri acara Tasyakuran Khitanan putra kami :'
            },
            footer_quote: {
              content: footerQuoteContent
            },
            galleries: galleryPhotos,
            gift_title: giftTitle,
            gift_message: giftMessage,
            shipping_address: shippingAddress,
            gifts: bankList,
            music: inv.music
          };

          setApiData(formatted);
        }
      })
      .catch(err => console.error("Error fetching preview data:", err));
  }, [slug, customData]);

  useEffect(() => {
    if (!isOpen) {
      document.body.style.overflow = 'hidden';
      window.scrollTo(0, 0);
    } else {
      document.body.style.overflow = '';
      document.body.style.overflowX = 'hidden';
      window.scrollTo(0, 0);
    }
    return () => {
      document.body.style.overflow = '';
      document.body.style.overflowX = 'hidden';
    };
  }, [isOpen]);

  const cachedMusicFallback = (() => {
    try {
      return JSON.parse(sessionStorage.getItem(`draft_music_${slug}`) || '{}');
    } catch (e) {
      return {};
    }
  })();

  const isSample = isPreview || !slug || slug === 'demo' || slug === 'preview';

  const data = customData || apiData || {
    id: 1,
    child: {
      full_name: 'Muhammad Haneen Al-Faris',
      nickname: 'Haneen',
      father_name: 'Bpk. Ahmad',
      mother_name: 'Ibu Fatimah',
      photo_url: DEFAULT_CHILD_PHOTO,
    },
    schedules: [
      {
        event_name: 'Tasyakuran Khitanan',
        event_date: 'Minggu, 15 Maret 2026',
        start_time: '09:00',
        end_time: 'Selesai',
        event_address: 'Kediaman Bpk. Ahmad, Jakarta',
        google_map_link: 'https://maps.google.com',
      }
    ],
    hadith: {
      content: '“الْفِطْرَةُ خَمْسٌ: الْخِتَانُ وَالاِسْتِحْدَادُ وَقَصُّ الشَّارِبِ وَقَلْمُ الأَظْفَارِ وَنَتْفُ الإِبْطِ”',
      translation: 'Fitrah itu ada lima: khitan, mencukur bulu kemaluan, memotong kumis, memotong kuku, dan mencabut bulu ketiak.',
      source: '(HR. Bukhari no. 5889 & Muslim no. 257)'
    },
    blessing: {
      content: 'Dengan memohon rahmat dan ridho Allah Subhanahu Wa Ta’ala, kami mengundang Bapak/Ibu/Saudara/i untuk menghadiri acara Tasyakuran Khitanan putra kami :'
    },
    footer_quote: {
      content: 'Semoga menjadi anak yang soleh, berbakti kepada kedua orang tua, agama, bangsa dan negara. Aamiin.'
    },
    galleries: isSample ? DEFAULT_KHITAN_PHOTOS.map(url => ({ photo_url: url })) : [],
    gift_title: 'Hadiah & Amplop Digital',
    gift_message: 'Bagi keluarga dan sahabat yang ingin memberikan kado / hadiah untuk ananda, dapat disalurkan melalui rekening di bawah ini.',
    gifts: [
      { bank_name: 'BCA', account_number: '7820491823', account_name: 'Ahmad' }
    ],
    music: { url: DEFAULT_MUSIC }
  };

  const mainPhoto = data.child?.photo_url || DEFAULT_CHILD_PHOTO;
  const rawMusicUrl = data.music?.url || cachedMusicFallback?.url || DEFAULT_MUSIC;
  const musicUrl = rawMusicUrl.startsWith('http') || rawMusicUrl.startsWith('/') ? rawMusicUrl : `/${rawMusicUrl}`;

  const handleOpenInvitation = () => {
    setIsOpen(true);
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (audioRef.current) {
      audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  };

  const toggleMusic = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  };

  const handleRsvpSubmit = async (e) => {
    e.preventDefault();
    if (!rsvpName.trim() || !rsvpMsg.trim()) return;

    const newWish = { name: rsvpName, msg: rsvpMsg };
    setWishes(prev => [newWish, ...prev]);

    const targetId = invId || data.id;
    if (targetId) {
      try {
        await fetch(`/api/invitations/${targetId}/comments`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            guest_name: rsvpName,
            will_attend: rsvpAttend === '1' ? 1 : (rsvpAttend === '0' ? 0 : null),
            message: rsvpMsg,
            jumlah_tamu: 1
          })
        });
      } catch (err) {
        console.error("Error posting RSVP comment:", err);
      }
    }

    setRsvpName('');
    setRsvpMsg('');
    alert('Terima kasih! Doa dan ucapan kamu telah terkirim.');
  };

  return (
    <div className="khitan-container">
      <audio key={musicUrl} ref={audioRef} src={musicUrl} loop />

      {/* COVER MODAL */}
      <div className={`kh-cover-modal ${isOpen ? 'closed' : ''}`}>
        <img src="/images/khitan_cloud.png" alt="Cloud 1" className="kh-ornament-cloud-1" />
        <img src="/images/khitan_cloud.png" alt="Cloud 2" className="kh-ornament-cloud-2" />
        <img src="/images/khitan_cloud.png" alt="Cloud 3" className="kh-ornament-cloud-3" />
        <img src="/images/khitan_cloud.png" alt="Cloud 4" className="kh-ornament-cloud-4" />

        <div className="kh-ornament-star" style={{ top: '60px', left: '40px' }}>✨</div>
        <div className="kh-ornament-star" style={{ top: '110px', right: '50px', animationDelay: '1s' }}>🌟</div>
        <div className="kh-ornament-star" style={{ top: '220px', left: '30px', animationDelay: '1.5s' }}>✨</div>

        <div className="kh-cover-card">
          <div className="kh-cover-subtitle">UNDANGAN TASYAKURAN KHITANAN</div>
          <h1 className="kh-cover-title">{data?.child?.full_name || 'Muhammad Haneen'}</h1>

          <div className="kh-cover-photo-wrapper">
            <img
              src={mainPhoto}
              alt="Foto Anak"
              className="kh-cover-photo"
              onError={(e) => { e.currentTarget.src = DEFAULT_CHILD_PHOTO; }}
            />
          </div>

          <p className="kh-cover-sub">
            Kepada Yth. Bapak/Ibu/Saudara/i{guestParam ? ':' : ''}<br />
            {guestParam && (
              <>
                <strong style={{ fontSize: '1.05rem', color: 'var(--kh-dark)' }}>{guestParam}</strong>
                <br />
              </>
            )}
            Kami mengundang Anda untuk hadir dalam Tasyakuran Khitanan putra kami.
          </p>

          <button className="kh-btn-open" onClick={handleOpenInvitation}>
            <i className="ti ti-mail-opened" /> Buka Undangan 💌
          </button>
        </div>
      </div>

      {/* HERO & SKY HEADER (DESIGN AFTERS COVER) */}
      <header className="kh-hero-sky-header">
        {/* Animated Sun & Floating Cloud Ornaments */}
        <img src="/images/khitan_sun.png" alt="Matahari" className="kh-header-sun" />
        <img src="/images/khitan_cloud.png" alt="Cloud Left" className="kh-hdr-cloud kh-hdr-cloud-left" />
        <img src="/images/khitan_cloud.png" alt="Cloud Right" className="kh-hdr-cloud kh-hdr-cloud-right" />
        <img src="/images/khitan_cloud.png" alt="Cloud Center" className="kh-hdr-cloud kh-hdr-cloud-center" />

        <div className="kh-ornament-star" style={{ top: '30px', left: '120px' }}>✨</div>
        <div className="kh-ornament-star" style={{ top: '80px', left: '20px', animationDelay: '1s' }}>🌟</div>
        <div className="kh-ornament-star" style={{ top: '100px', right: '35px', animationDelay: '1.5s' }}>✨</div>

        <div className="kh-hero-card">
          <div className="kh-bismillah">بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ</div>
          
          <span className="kh-badge" style={{ marginTop: '0.4rem' }}>
            Tasyakuran Khitanan
          </span>

          <div className="kh-hero-photo-wrapper">
            <img
              src={mainPhoto}
              alt={data.child?.full_name}
              className="kh-hero-photo"
              onError={(e) => { e.currentTarget.src = DEFAULT_CHILD_PHOTO; }}
            />
          </div>

          <h1 className="kh-hero-name">{data.child?.full_name}</h1>
          {data.child?.nickname && (
            <div className="kh-hero-nickname">"{data.child?.nickname}"</div>
          )}

          <p className="kh-hero-parents">
            Putra dari Pasangan:<br />
            <strong>Bpk. {data.child?.father_name} &amp; Ibu {data.child?.mother_name}</strong>
          </p>

          <p className="kh-hero-blessing">
            "{data.blessing?.content}"
          </p>
        </div>
      </header>

      {/* MAIN CONTENT SECTION */}
      <section className="kh-section">
        {/* HADITS BOX */}
        {data.hadith && (
          <div className="kh-hadits-box">
            {data.hadith.content && <div className="kh-arabic">{data.hadith.content}</div>}
            {data.hadith.translation && <p className="kh-hadits-text">"{data.hadith.translation}"</p>}
            {data.hadith.source && <div className="kh-hadits-source">{data.hadith.source}</div>}
          </div>
        )}

        {/* SCHEDULE */}
        {data.schedules?.map((sched, idx) => (
          <div className="kh-schedule-card" key={idx}>
            <div className="kh-schedule-title">📍 {sched.event_name}</div>
            <div className="kh-info-row">
              <div className="kh-info-icon">📅</div>
              <div>
                <strong>{sched.event_date}</strong>
              </div>
            </div>
            <div className="kh-info-row">
              <div className="kh-info-icon">⏰</div>
              <div>
                Pukul <strong>{sched.start_time} WIB - {sched.end_time}</strong>
              </div>
            </div>
            <div className="kh-info-row">
              <div className="kh-info-icon">🏠</div>
              <div>{sched.event_address}</div>
            </div>
            {sched.google_map_link && (
              <a
                href={sched.google_map_link}
                target="_blank"
                rel="noopener noreferrer"
                className="kh-btn-maps"
              >
                🗺️ Petunjuk Lokasi (Google Maps)
              </a>
            )}
          </div>
        ))}

        {/* PHOTO GALLERY GRID */}
        {data.galleries && data.galleries.length > 0 && (
          <div className="kh-card" style={{ marginTop: '1.5rem' }}>
            <span className="kh-badge">
              Galeri Foto
            </span>
            <h3 style={{ fontFamily: 'var(--kh-font-heading)', fontSize: '1.3rem', marginBottom: '0.4rem' }}>
              Galeri Kebahagiaan
            </h3>
            <p className="kh-subtitle" style={{ fontSize: '0.82rem', marginBottom: '1.25rem' }}>
              Klik foto untuk melihat ukuran penuh
            </p>

            <div className="kh-gallery-grid">
              {data.galleries.map((g, idx) => (
                <div 
                  className="kh-gallery-item" 
                  key={idx}
                  onClick={() => setSelectedImg(g.photo_url)}
                >
                  <img src={g.photo_url} alt={`Galeri ${idx+1}`} className="kh-gallery-img" />
                  <div className="kh-gallery-overlay">
                    <i className="ti ti-search" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* GIFTS */}
        {(data.gifts?.length > 0 || data.shipping_address) && (
          <div className="kh-card" style={{ marginTop: '1.5rem' }}>
            <span className="kh-badge">🎁 Hadiah &amp; Amplop</span>
            <h3 style={{ fontFamily: 'var(--kh-font-heading)', fontSize: '1.3rem', marginBottom: '0.5rem' }}>
              {data.gift_title || 'Amplop Digital'}
            </h3>
            <p className="kh-subtitle" style={{ fontSize: '0.82rem', marginBottom: '1rem' }}>
              {data.gift_message}
            </p>

            {data.gifts?.map((g, i) => (
              <div key={i} className="kh-gift-card">
                <div style={{ fontWeight: 800, color: 'var(--kh-primary-dark)', fontSize: '0.9rem' }}>{g.bank_name}</div>
                <div style={{ fontSize: '1.1rem', fontWeight: 700, margin: '4px 0', letterSpacing: '1px' }}>{g.account_number}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--kh-muted)' }}>a.n. {g.account_name}</div>
                <button
                  className="kh-copy-btn"
                  onClick={() => {
                    navigator.clipboard.writeText(g.account_number);
                    alert(`Nomor rekening ${g.bank_name} (${g.account_number}) berhasil disalin!`);
                  }}
                >
                  📋 Salin Nomor Rekening
                </button>
              </div>
            ))}

            {data.shipping_address && (
              <div className="kh-gift-card" style={{ marginTop: data.gifts?.length > 0 ? '0.85rem' : 0 }}>
                <div style={{ fontWeight: 800, color: 'var(--kh-primary-dark)', fontSize: '0.9rem', marginBottom: '4px' }}>
                  📦 Alamat Pengiriman Kado
                </div>
                <div style={{ fontSize: '0.85rem', color: 'var(--kh-dark)', lineHeight: '1.55', whiteSpace: 'pre-line' }}>
                  {data.shipping_address}
                </div>
                <button
                  className="kh-copy-btn"
                  onClick={() => {
                    navigator.clipboard.writeText(data.shipping_address);
                    alert('Alamat pengiriman kado berhasil disalin!');
                  }}
                >
                  📋 Salin Alamat
                </button>
              </div>
            )}
          </div>
        )}

        {/* RSVP & WISHES */}
        <div className="kh-card" style={{ marginTop: '1.5rem' }}>
          <span className="kh-badge">✍️ Doa &amp; Ucapan</span>
          <h3 style={{ fontFamily: 'var(--kh-font-heading)', fontSize: '1.3rem', marginBottom: '1rem' }}>
            Kirim Doa Restu
          </h3>

          <form onSubmit={handleRsvpSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <input
              type="text"
              placeholder="Nama Anda"
              value={rsvpName}
              onChange={e => setRsvpName(e.target.value)}
              required
              style={{
                padding: '0.75rem 1rem',
                borderRadius: '12px',
                border: '1px solid var(--kh-border)',
                fontSize: '0.9rem',
                outline: 'none'
              }}
            />
            <select
              value={rsvpAttend}
              onChange={e => setRsvpAttend(e.target.value)}
              style={{
                padding: '0.75rem 1rem',
                borderRadius: '12px',
                border: '1px solid var(--kh-border)',
                fontSize: '0.9rem',
                outline: 'none',
                background: '#fff'
              }}
            >
              <option value="1">Hadir</option>
              <option value="0">Tidak Hadir</option>
            </select>
            <textarea
              rows={3}
              placeholder="Tuliskan ucapan dan doa terbaik untuk ananda..."
              value={rsvpMsg}
              onChange={e => setRsvpMsg(e.target.value)}
              required
              style={{
                padding: '0.75rem 1rem',
                borderRadius: '12px',
                border: '1px solid var(--kh-border)',
                fontSize: '0.9rem',
                outline: 'none',
                resize: 'none'
              }}
            />
            <button
              type="submit"
              className="kh-btn-open"
              style={{ justifyContent: 'center', marginTop: '0.25rem' }}
            >
              Kirim Ucapan &amp; Doa 🙏
            </button>
          </form>

          {/* WISHES LIST */}
          {wishes.length > 0 && (
            <div style={{ marginTop: '1.5rem', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {wishes.map((w, idx) => (
                <div key={idx} style={{ background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '12px', border: '1px solid var(--kh-border)' }}>
                  <strong style={{ fontSize: '0.85rem', color: 'var(--kh-primary-dark)' }}>{w.name}</strong>
                  <p style={{ fontSize: '0.82rem', color: 'var(--kh-dark)', marginTop: '2px', lineHeight: '1.5' }}>{w.msg}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Lightbox Modal */}
      {selectedImg && (
        <div className="kh-lightbox-modal" onClick={() => setSelectedImg(null)}>
          <div className="kh-lightbox-content" onClick={(e) => e.stopPropagation()}>
            <button className="kh-lightbox-close" onClick={() => setSelectedImg(null)}>✕</button>
            <img src={selectedImg} alt="Enlarged view" className="kh-lightbox-img" />
          </div>
        </div>
      )}

      {/* FOOTER */}
      <footer className="kh-footer">
        <p style={{ whiteSpace: 'pre-line', lineHeight: '1.6' }}>{data.footer_quote?.content}</p>
        <p style={{ fontSize: '0.75rem', marginTop: '1.5rem', opacity: 0.7 }}>
          Dibuat dengan ❤️ oleh datangya.site
        </p>
      </footer>

      {/* MUSIC FAB TOGGLE */}
      {isOpen && createPortal(
        <button className={`kh-music-fab ${isPlaying ? 'playing' : ''}`} onClick={toggleMusic} title="Toggle Musik">
          <i className={`ti ${isPlaying ? 'ti-music' : 'ti-music-off'}`} />
        </button>,
        document.body
      )}
    </div>
  );
}
