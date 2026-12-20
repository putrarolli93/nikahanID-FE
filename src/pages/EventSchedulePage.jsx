import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function EventSchedulePage() {
  const { templateSlug } = useParams();
  const navigate = useNavigate();
  const { user, token } = useAuth();

  const isAqiqah = templateSlug?.includes("aqiqah");
  const isKhitan = templateSlug?.includes("khitan");
  const isChildEvent = isAqiqah || isKhitan;

  const [form, setForm] = useState({
    groomName: "", // For Aqiqah/Khitan: Nama Lengkap Bayi/Anak
    brideName: "", // For Aqiqah/Khitan: Nama Panggilan Bayi/Anak
    slug: "",
    akadDate: "",
    akadTime: "",
    akadEndTime: "",
    hasResepsi: false,
    resepsiDate: "",
    resepsiTime: "",
    resepsiEndTime: "",
  });

  const [errors, setErrors] = useState({});
  const [apiLoading, setApiLoading] = useState(false);
  const [slugStatus, setSlugStatus] = useState("idle"); // idle, checking, available, unavailable
  const [slugMessage, setSlugMessage] = useState("");

  // Load pending data if exists
  useEffect(() => {
    const pendingKey = isAqiqah
      ? "pending_aqiqah_create"
      : isKhitan
        ? "pending_khitan_create"
        : "pending_wedding_create";
    const pendingData = sessionStorage.getItem(pendingKey);
    if (pendingData) {
      try {
        const parsed = JSON.parse(pendingData);
        if (parsed.templateSlug === templateSlug && parsed.form) {
          setForm((prev) => ({ ...prev, ...parsed.form }));
        }
      } catch (err) {
        console.error("Error parsing pending data", err);
      }
    }
  }, [templateSlug, isAqiqah, isKhitan]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => {
      const newForm = {
        ...prev,
        [name]: type === "checkbox" ? checked : value,
        ...(name === "hasResepsi" && !checked
          ? { resepsiDate: "", resepsiTime: "", resepsiEndTime: "" }
          : {}),
      };
      
      const slugify = (text) => text.toString().toLowerCase().trim().replace(/\s+/g, '-').replace(/[^\w\-]+/g, '').replace(/\-\-+/g, '-');

      if (isChildEvent) {
        if (name === "groomName" || name === "brideName") {
          const childName = name === "brideName" ? (value || prev.groomName) : (prev.brideName || value);
          const prefix = isAqiqah ? "aqiqah" : "khitan";
          if (childName) {
            newForm.slug = `${prefix}-${slugify(childName)}`;
          } else {
            newForm.slug = "";
          }
        }
      } else {
        // Wedding auto-slug
        if (name === "groomName" || name === "brideName") {
          const groom = name === "groomName" ? value : prev.groomName;
          const bride = name === "brideName" ? value : prev.brideName;
          if (groom || bride) {
            let baseSlug = '';
            if (groom && bride) baseSlug = `${slugify(groom)}-dan-${slugify(bride)}`;
            else if (groom) baseSlug = slugify(groom);
            else if (bride) baseSlug = slugify(bride);
            newForm.slug = baseSlug;
          } else {
            newForm.slug = "";
          }
        }
      }

      // If user types custom slug, format it
      if (name === "slug") {
        newForm.slug = value.toLowerCase().replace(/\s+/g, '-').replace(/[^\w\-]+/g, '');
      }

      return newForm;
    });
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  // Check slug availability
  useEffect(() => {
    if (!form.slug) {
      setSlugStatus("idle");
      setSlugMessage("");
      return;
    }

    const checkTimeout = setTimeout(async () => {
      setSlugStatus("checking");
      try {
        const res = await fetch(`/api/invitations/check-slug/${form.slug}`);
        if (res.ok) {
          setSlugStatus("available");
          setSlugMessage("Tersedia");
        } else {
          setSlugStatus("unavailable");
          setSlugMessage("Sudah digunakan");
        }
      } catch (err) {
        setSlugStatus("idle");
        setSlugMessage("");
      }
    }, 500); // 500ms debounce

    return () => clearTimeout(checkTimeout);
  }, [form.slug]);

  const validate = () => {
    const newErrors = {};
    if (isChildEvent) {
      if (!form.groomName.trim()) {
        newErrors.groomName = isAqiqah ? "Nama lengkap bayi wajib diisi." : "Nama lengkap anak wajib diisi.";
      }
      if (!form.slug.trim()) newErrors.slug = "Link undangan wajib diisi.";
      if (slugStatus === "checking") newErrors.slug = "Sedang mengecek ketersediaan link...";
      if (slugStatus === "unavailable") newErrors.slug = "Link undangan sudah digunakan, silakan ganti.";
      if (!form.akadDate) {
        newErrors.akadDate = isAqiqah ? "Tanggal acara aqiqah wajib diisi." : "Tanggal acara khitanan wajib diisi.";
      }
      if (!form.akadTime) newErrors.akadTime = "Jam acara wajib diisi.";
    } else {
      if (!form.groomName.trim()) newErrors.groomName = "Nama mempelai pria wajib diisi.";
      if (!form.brideName.trim()) newErrors.brideName = "Nama mempelai wanita wajib diisi.";
      if (!form.slug.trim()) newErrors.slug = "Link undangan wajib diisi.";
      if (slugStatus === "checking") newErrors.slug = "Sedang mengecek ketersediaan link...";
      if (slugStatus === "unavailable") newErrors.slug = "Link undangan sudah digunakan, silakan ganti.";
      if (!form.akadDate) newErrors.akadDate = "Tanggal akad wajib diisi.";
      if (!form.akadTime) newErrors.akadTime = "Jam akad wajib diisi.";
      if (form.hasResepsi) {
        if (!form.resepsiDate) newErrors.resepsiDate = "Tanggal resepsi wajib diisi jika diaktifkan.";
        if (!form.resepsiTime) newErrors.resepsiTime = "Jam resepsi wajib diisi jika diaktifkan.";
      }
    }
    return newErrors;
  };

  const handleNext = async () => {
    const newErrors = validate();
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    const pendingKey = isAqiqah
      ? "pending_aqiqah_create"
      : isKhitan
        ? "pending_khitan_create"
        : "pending_wedding_create";
    sessionStorage.setItem(pendingKey, JSON.stringify({ templateSlug, form }));

    if (!user) {
      // User is not logged in, redirect to login page first
      navigate("/login?redirect=create-draft");
      return;
    }

    // Create Draft invitation
    setApiLoading(true);
    try {
      const response = await fetch(`/api/invitations`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
          templateSlug,
          category: isAqiqah ? "aqiqah" : isKhitan ? "khitan" : "wedding",
          ...form
        })
      });

      const result = await response.json();
      setApiLoading(false);

      if (response.ok && result.success) {
        sessionStorage.removeItem(pendingKey);
        if (result.data?.slug) {
          sessionStorage.setItem(
            `draft_akad_${result.data.slug}`,
            JSON.stringify({
              event_date: form.akadDate,
              start_time: form.akadTime,
              end_time: form.akadEndTime,
            })
          );
          if (!isChildEvent && form.hasResepsi) {
            sessionStorage.setItem(
              `draft_resepsi_${result.data.slug}`,
              JSON.stringify({
                event_date: form.resepsiDate,
                start_time: form.resepsiTime,
                end_time: form.resepsiEndTime,
              })
            );
          }
        }
        navigate(`/create-wizard/${result.data.slug}`);
      } else {
        alert(result.message || "Gagal membuat draf undangan");
      }
    } catch (error) {
      console.error("Error creating draft", error);
      setApiLoading(false);
      alert("Koneksi internet bermasalah. Gagal membuat draf.");
    }
  };

  const handleBack = () => {
    navigate(`/templates/${templateSlug}`);
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    return d.toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  };

  return (
    <div className="event-schedule-page page-enter">
      {/* ── PROGRESS STEPS ── */}
      <div className="es-progress-wrap">
        <div className="es-progress">
          <div className="es-step done">
            <div className="es-step-circle">✓</div>
            <span>Pilih Template</span>
          </div>
          <div className="es-step-line done" />
          <div className="es-step active">
            <div className="es-step-circle">2</div>
            <span>Jadwal Acara</span>
          </div>
          <div className="es-step-line" />
          <div className="es-step">
            <div className="es-step-circle">3</div>
            <span>Pengisian Detail</span>
          </div>
        </div>
      </div>

      {/* ── CONTENT ── */}
      <div className="es-content">
        <div className="es-card">
          {/* Header */}
          <div className="es-header">
            <div className="es-header-icon">{isAqiqah ? "👶" : isKhitan ? "👦" : "💍"}</div>
            <h1 className="es-title">
              {isAqiqah
                ? "Detail Tasyakuran Aqiqah"
                : isKhitan
                  ? "Detail Tasyakuran Khitanan"
                  : "Jadwal Acara Nikah"}
            </h1>
            <p className="es-subtitle">
              {isAqiqah
                ? "Masukkan detail nama bayi dan jadwal acara tasyakuran aqiqah."
                : isKhitan
                  ? "Masukkan detail nama anak dan jadwal acara tasyakuran khitanan."
                  : "Masukkan detail nama dan jadwal acara pernikahanmu."}
            </p>
          </div>

          {/* ── NAMA / DETAIL PERTAMA ── */}
          <div className="es-section">
            <div className="es-section-label">
              <span className="es-section-icon">{isAqiqah ? "👶" : isKhitan ? "👦" : "👰"}</span>
              {isAqiqah ? "Informasi Buah Hati" : isKhitan ? "Informasi Anak" : "Nama Mempelai"}
            </div>

            <div className="es-form-row" style={isChildEvent ? { gridTemplateColumns: "1fr 1fr" } : undefined}>
              <div className="es-form-group">
                <label className="es-label" htmlFor="groomName">
                  {isAqiqah ? "Nama Lengkap Bayi" : isKhitan ? "Nama Lengkap Anak" : "Mempelai Pria"}
                </label>
                <input
                  id="groomName"
                  name="groomName"
                  type="text"
                  className={`es-input${errors.groomName ? " es-input-error" : ""}`}
                  placeholder={
                    isAqiqah
                      ? "cth. Muhammad Rayyan Al-Farisi"
                      : isKhitan
                        ? "cth. Muhammad Haneen Al-Fatih"
                        : "Nama lengkap / panggilan"
                  }
                  value={form.groomName}
                  onChange={handleChange}
                  disabled={apiLoading}
                />
                {errors.groomName && (
                  <span className="es-error">{errors.groomName}</span>
                )}
              </div>

              {!isChildEvent && (
                <div className="es-and-sep">
                  <span>&amp;</span>
                </div>
              )}

              <div className="es-form-group">
                <label className="es-label" htmlFor="brideName">
                  {isAqiqah ? "Nama Panggilan Bayi" : isKhitan ? "Nama Panggilan Anak" : "Mempelai Wanita"}
                </label>
                <input
                  id="brideName"
                  name="brideName"
                  type="text"
                  className={`es-input${errors.brideName ? " es-input-error" : ""}`}
                  placeholder={isAqiqah ? "cth. Rayyan" : isKhitan ? "cth. Haneen" : "Nama lengkap / panggilan"}
                  value={form.brideName}
                  onChange={handleChange}
                  disabled={apiLoading}
                />
                {errors.brideName && (
                  <span className="es-error">{errors.brideName}</span>
                )}
              </div>
            </div>



            {/* Custom URL Input */}
            <div className="es-form-row" style={{ marginTop: '1.5rem' }}>
              <div className="es-form-group" style={{ flex: 1 }}>
                <label className="es-label" htmlFor="slug">
                  Custom Link Undangan
                </label>
                <div className="es-slug-input-wrapper">
                  <span className="es-slug-prefix">datangya.site/template/{templateSlug}/</span>
                  <input
                    id="slug"
                    name="slug"
                    type="text"
                    className="es-slug-input"
                    placeholder={isAqiqah ? "aqiqah-rayyan" : isKhitan ? "khitan-haneen" : "nama-kamu-dan-pasangan"}
                    value={form.slug}
                    onChange={handleChange}
                    disabled={apiLoading}
                  />
                </div>
                {form.slug && (
                  <div style={{ marginTop: '0.5rem', display: 'flex', alignItems: 'center' }}>
                    {slugStatus === 'checking' && <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#94a3b8', fontSize: '0.9rem' }}>⌛ Mengecek ketersediaan...</span>}
                    {slugStatus === 'available' && <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#22c55e', fontSize: '0.9rem', fontWeight: 'bold' }}>✅ Link tersedia dan bisa digunakan</span>}
                    {slugStatus === 'unavailable' && <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#ef4444', fontSize: '0.9rem', fontWeight: 'bold' }}>❌ Link sudah terpakai, silakan cari yang lain</span>}
                  </div>
                )}
                {errors.slug && (
                  <span className="es-error">{errors.slug}</span>
                )}
                <p style={{ color: '#64748b', fontSize: '0.85rem', marginTop: '0.5rem' }}>Hanya huruf, angka, dan tanda hubung (-). Tanpa spasi.</p>
              </div>
            </div>
          </div>

          <div className="es-divider" />

          {/* ── JADWAL ACARA ── */}
          <div className="es-section">
            <div className="es-section-label">
              <span className="es-section-icon">🕌</span>
              {isAqiqah ? "Acara Tasyakuran & Aqiqah" : isKhitan ? "Acara Tasyakuran Khitanan" : "Acara Akad Nikah"}
              <span className="es-badge-required">Wajib</span>
            </div>

            <div className="es-datetime-row">
              <div className="es-form-group es-flex-2">
                <label className="es-label" htmlFor="akadDate">
                  {isAqiqah ? "Tanggal Acara Aqiqah" : isKhitan ? "Tanggal Acara Khitanan" : "Tanggal Akad"}
                </label>
                <input
                  id="akadDate"
                  name="akadDate"
                  type="date"
                  className={`es-input${errors.akadDate ? " es-input-error" : ""}`}
                  value={form.akadDate}
                  onChange={handleChange}
                  disabled={apiLoading}
                />
                {form.akadDate && (
                  <span className="es-date-preview">{formatDate(form.akadDate)}</span>
                )}
                {errors.akadDate && (
                  <span className="es-error">{errors.akadDate}</span>
                )}
              </div>

              <div className="es-form-group es-flex-1">
                <label className="es-label" htmlFor="akadTime">
                  Jam Mulai
                </label>
                <input
                  id="akadTime"
                  name="akadTime"
                  type="time"
                  className={`es-input${errors.akadTime ? " es-input-error" : ""}`}
                  value={form.akadTime}
                  onChange={handleChange}
                  disabled={apiLoading}
                />
                {errors.akadTime && (
                  <span className="es-error">{errors.akadTime}</span>
                )}
              </div>

              <div className="es-form-group es-flex-1">
                <label className="es-label" htmlFor="akadEndTime">
                  Jam Berakhir
                </label>
                <input
                  id="akadEndTime"
                  name="akadEndTime"
                  type="time"
                  className={`es-input${errors.akadEndTime ? " es-input-error" : ""}`}
                  value={form.akadEndTime}
                  onChange={handleChange}
                  disabled={apiLoading}
                />
                <span className="es-field-hint">Kosongkan jika s/d selesai</span>
                {errors.akadEndTime && (
                  <span className="es-error">{errors.akadEndTime}</span>
                )}
              </div>
            </div>
          </div>

          {!isChildEvent && <div className="es-divider" />}

          {/* ── RESEPSI (WEDDING ONLY) ── */}
          {!isChildEvent && (
            <div className="es-section">
              <div className="es-resepsi-header">
                <div className="es-section-label">
                  <span className="es-section-icon">🥂</span>
                  Acara Resepsi
                </div>
                <label className="es-toggle-label" htmlFor="hasResepsi">
                  <input
                    id="hasResepsi"
                    name="hasResepsi"
                    type="checkbox"
                    className="es-toggle-input"
                    checked={form.hasResepsi}
                    onChange={handleChange}
                    disabled={apiLoading}
                  />
                  <span className="es-toggle-track">
                    <span className="es-toggle-thumb" />
                  </span>
                  <span className="es-toggle-text">
                    {form.hasResepsi ? "Ada resepsi" : "Tidak ada resepsi"}
                  </span>
                </label>
              </div>

              {form.hasResepsi && (
                <div className="es-resepsi-fields page-enter">
                  <div className="es-datetime-row">
                    <div className="es-form-group es-flex-2">
                      <label className="es-label" htmlFor="resepsiDate">
                        Tanggal Resepsi
                      </label>
                      <input
                        id="resepsiDate"
                        name="resepsiDate"
                        type="date"
                        className={`es-input${errors.resepsiDate ? " es-input-error" : ""}`}
                        value={form.resepsiDate}
                        onChange={handleChange}
                        disabled={apiLoading}
                      />
                      {form.resepsiDate && (
                        <span className="es-date-preview">{formatDate(form.resepsiDate)}</span>
                      )}
                      {errors.resepsiDate && (
                        <span className="es-error">{errors.resepsiDate}</span>
                      )}
                    </div>

                    <div className="es-form-group es-flex-1">
                      <label className="es-label" htmlFor="resepsiTime">
                        Jam Mulai
                      </label>
                      <input
                        id="resepsiTime"
                        name="resepsiTime"
                        type="time"
                        className={`es-input${errors.resepsiTime ? " es-input-error" : ""}`}
                        value={form.resepsiTime}
                        onChange={handleChange}
                        disabled={apiLoading}
                      />
                      {errors.resepsiTime && (
                        <span className="es-error">{errors.resepsiTime}</span>
                      )}
                    </div>

                    <div className="es-form-group es-flex-1">
                      <label className="es-label" htmlFor="resepsiEndTime">
                        Jam Berakhir
                      </label>
                      <input
                        id="resepsiEndTime"
                        name="resepsiEndTime"
                        type="time"
                        className={`es-input${errors.resepsiEndTime ? " es-input-error" : ""}`}
                        value={form.resepsiEndTime}
                        onChange={handleChange}
                        disabled={apiLoading}
                      />
                      <span className="es-field-hint">Kosongkan jika s/d selesai</span>
                      {errors.resepsiEndTime && (
                        <span className="es-error">{errors.resepsiEndTime}</span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── ACTIONS ── */}
          <div className="es-actions">
            <button className="es-btn-back" onClick={handleBack} disabled={apiLoading}>
              ← Kembali
            </button>
            <button className="es-btn-next" onClick={handleNext} disabled={apiLoading}>
              {apiLoading ? "Memproses..." : "Lanjutkan →"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
