import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { CATEGORIES } from "../data/templates";
import SEO from "../components/shared/SEO";

const CAT_LABELS = {
  wedding: "Pernikahan",
  pernikahan: "Pernikahan",
  aqiqah: "Aqiqah",
  khitan: "Khitan",
};

export default function TemplatesPage() {
  const navigate = useNavigate();
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [activeCategory, setActiveCategory] = useState("Semua");
  const [sortBy, setSortBy] = useState("Terbaru");

  const catalogSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      {
        "@type": "ListItem",
        "position": 1,
        "name": "Beranda",
        "item": "https://datangya.site/"
      },
      {
        "@type": "ListItem",
        "position": 2,
        "name": "Katalog Template Undangan",
        "item": "https://datangya.site/templates"
      }
    ]
  };

  useEffect(() => {
    fetch(`/api/templates`)
      .then((res) => {
        if (!res.ok) throw new Error("Network error");
        return res.json();
      })
      .then((json) => {
        if (json.success) {
          setTemplates(json.data);
        } else {
          setError(true);
        }
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  const getCategoryLabel = (cat) => CAT_LABELS[cat?.toLowerCase()] || cat || "Pernikahan";

  const filtered = activeCategory === "Semua"
    ? templates
    : templates.filter(t => getCategoryLabel(t.category) === activeCategory);

  const sorted = [...filtered].sort((a, b) => {
    if (sortBy === "Terbaru") {
      return (b.id || 0) - (a.id || 0);
    }
    if (sortBy === "Terpopuler") {
      return (b.view_count || 0) - (a.view_count || 0);
    }
    if (sortBy === "Gratis Dulu") {
      if (a.is_premium !== b.is_premium) {
        return (a.is_premium || 0) - (b.is_premium || 0);
      }
      return (a.price || 0) - (b.price || 0);
    }
    if (sortBy === "Harga Terendah") {
      return (a.price || 0) - (b.price || 0);
    }
    if (sortBy === "Harga Tertinggi") {
      return (b.price || 0) - (a.price || 0);
    }
    return 0;
  });
  
  return (
    <div className="page-enter">
      <SEO 
        title="Katalog Template Undangan Digital - Gratis & Premium"
        description="Temukan pilihan template undangan pernikahan digital elegan, aqiqah, & khitan. Pilih desain kesukaanmu & buat dalam hitungan menit."
        keywords="katalog template undangan, desain undangan pernikahan, template undangan digital gratis, template aqiqah, template khitan"
        schemaData={catalogSchema}
      />
      <div className="templates-hero">
        <div className="tag">Pilihan Template Cantik</div>
        <h1>Template untuk Setiap Momen</h1>
        <p>Dari pernikahan yang mewah, aqiqah yang hangat, hingga syukuran khitanan — temukan template yang paling cocok untuk acaramu.</p>
      </div>

      <div className="templates-filters">
        {CATEGORIES.map(cat => (
          <button
            key={cat}
            className={`filter-btn${activeCategory === cat ? " active" : ""}`}
            onClick={() => setActiveCategory(cat)}
          >{cat}</button>
        ))}
        <div className="templates-sort">
          <span className="sort-label">Urutkan:</span>
          <select 
            className="sort-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="Terbaru">Terbaru</option>
            <option value="Terpopuler">Terpopuler</option>
            <option value="Gratis Dulu">Gratis Dulu</option>
            <option value="Harga Terendah">Harga Terendah</option>
            <option value="Harga Tertinggi">Harga Tertinggi</option>
          </select>
        </div>
      </div>

      <div className="templates-grid">
        {loading ? (
          <div style={{ gridColumn: "1/-1", textAlign: "center", padding: "3rem", color: "var(--muted)" }}>Memuat template...</div>
        ) : error ? (
          <div style={{ gridColumn: "1/-1", textAlign: "center", padding: "3rem", color: "var(--brand)" }}>Gagal memuat template. Coba refresh halaman.</div>
        ) : sorted.length === 0 ? (
          <div style={{ gridColumn: "1/-1", textAlign: "center", padding: "3rem", color: "var(--muted)" }}>
            Belum ada template untuk kategori <strong>{activeCategory}</strong>.
          </div>
        ) : (
          sorted.map(t => (
            <div className="tmpl-card" key={t.id} onClick={() => navigate(`/templates/${t.slug}`)}>
              <div className="phone-mockup-wrapper" style={{ height: "260px" }}>
                <div 
                  className="phone-mockup"
                  style={{ 
                    width: "120px", height: "240px",
                    backgroundImage: `url(${t.preview_url_mobile || t.preview_url || t.thumbnail_url})` 
                  }} 
                />
                <span className={t.is_premium === 1 ? "tmpl-badge-pro" : "tmpl-badge-free"}>
                  {t.is_premium === 1 ? "PREMIUM" : "GRATIS"}
                </span>
              </div>
              <div className="tmpl-info">
                <div className="tmpl-name">{t.name}</div>
                <div className="tmpl-meta">
                  <span>{getCategoryLabel(t.category)}</span>
                  {t.is_premium === 1 && t.price && (
                    <>
                      <span className="tmpl-dot"/>
                      <span style={{color: 'var(--brand)', fontWeight: '800'}}>
                        Rp {new Intl.NumberFormat('id-ID').format(t.price)}
                      </span>
                    </>
                  )}
                </div>
                <button className="btn-tmpl" onClick={(e) => {
                  e.stopPropagation();
                  navigate(`/templates/${t.slug}`);
                }}>
                  Lihat Detail
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* CTA */}
      <div className="cta-bottom" style={{marginTop:0}}>
        <h2>Belum ketemu yang pas?</h2>
        <p>Template baru ditambahkan setiap minggu. Daftar sekarang dan dapatkan notifikasi template terbaru!</p>
        <button className="btn-cta-white" onClick={() => navigate("/register")}>Daftar Gratis</button>
      </div>
    </div>
  );
}