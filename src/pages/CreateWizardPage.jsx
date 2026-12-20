import React, { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const compressImage = (file, maxMb = 1, quality = 0.8) => {
  return new Promise((resolve) => {
    const maxSize = maxMb * 1024 * 1024;
    if (file.size <= maxSize) {
      resolve(file);
      return;
    }

    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let width = img.width;
        let height = img.height;

        const maxDimension = 1600;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }
            const safeName = file.name.replace(/\.[^/.]+$/, ".jpg");
            const compressedFile = new File([blob], safeName, {
              type: "image/jpeg",
              lastModified: Date.now(),
            });
            
            if (compressedFile.size > maxSize && quality > 0.3) {
              resolve(compressImage(compressedFile, maxMb, quality - 0.15));
            } else {
              resolve(compressedFile);
            }
          },
          "image/jpeg",
          quality
        );
      };
      img.onerror = () => {
        resolve(file);
      };
    };
    reader.onerror = () => {
      resolve(file);
    };
  });
};

const normalizeTime = (t) => {
  if (!t || typeof t !== "string") return "";
  const match = t.match(/^(\d{1,2}:\d{2})/);
  return match ? match[1].padStart(5, "0") : "";
};

const capitalizeName = (value) => {
  if (!value || typeof value !== "string") return "";
  return value.replace(/(^|[\s.-])([a-z\u00e0-\u024f])/g, (match, sep, char) => sep + char.toUpperCase());
};

const MAX_GALLERY_PHOTOS = 8;
const MAX_MUSIC_SIZE_MB = 4;
const MAX_MUSIC_SIZE_BYTES = MAX_MUSIC_SIZE_MB * 1024 * 1024;
const isCustomMusicUrl = (url) => {
  if (!url || typeof url !== "string") return false;
  return url.includes("/uploads/custom_music/");
};

export default function CreateWizardPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();

  const [weddingId, setWeddingId] = useState(null);
  const [invitationData, setInvitationData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeStep, setActiveStep] = useState(1);
  const [maxUnlockedStep, setMaxUnlockedStep] = useState(1);
  const [saving, setSaving] = useState(false);

  // Step 1: Bride & Groom State
  const [groom, setGroom] = useState({
    full_name: "", nickname: "", father_name: "", mother_name: "", address: "", instagram_username: "", photo_url: ""
  });
  const [groomFile, setGroomFile] = useState(null);
  const [groomPreview, setGroomPreview] = useState(null);
  const [groomPhotoUpload, setGroomPhotoUpload] = useState(null); // { previewUrl, progress, status: 'compressing' | 'uploading' | 'done' | 'error', error }
  const groomPhotoInputRef = useRef(null);

  const [bride, setBride] = useState({
    full_name: "", nickname: "", father_name: "", mother_name: "", address: "", instagram_username: "", photo_url: ""
  });
  const [brideFile, setBrideFile] = useState(null);
  const [bridePreview, setBridePreview] = useState(null);
  const [bridePhotoUpload, setBridePhotoUpload] = useState(null); // { previewUrl, progress, status: 'compressing' | 'uploading' | 'done' | 'error', error }
  const bridePhotoInputRef = useRef(null);

  const [defaultAvatars, setDefaultAvatars] = useState([]);
  const [groomPhotoType, setGroomPhotoType] = useState("upload");
  const [bridePhotoType, setBridePhotoType] = useState("upload");
  const [showExampleModal, setShowExampleModal] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  useEffect(() => {
    const fetchAvatars = async () => {
      try {
        const res = await fetch(`/api/invitations/default-avatars`);
        const json = await res.json();
        if (res.ok && json.success) {
          setDefaultAvatars(json.data);
        }
      } catch (err) {
        console.error("Error fetching avatars:", err);
      }
    };
    fetchAvatars();
  }, []);

  // Step 2: Event Details State
  const [akad, setAkad] = useState({
    event_address: "", google_map_link: "", event_date: "", start_time: "", end_time: ""
  });
  const [hasResepsi, setHasResepsi] = useState(false);
  const [resepsi, setResepsi] = useState({
    event_address: "", google_map_link: "", event_date: "", start_time: "", end_time: ""
  });

  // Step 3: Love Stories
  const [stories, setStories] = useState([]);
  const [newStory, setNewStory] = useState({ title: "", story_date: "", description: "", photo_url: "" });
  const [editingStoryId, setEditingStoryId] = useState(null);
  const [editingOriginalPhotoUrl, setEditingOriginalPhotoUrl] = useState("");
  const [storyUpload, setStoryUpload] = useState(null); // { previewUrl, progress, status: 'compressing' | 'uploading' | 'done' | 'error', error }
  const [storyLoading, setStoryLoading] = useState(false);
  const storyPhotoInputRef = useRef(null);
  const storyFormRef = useRef(null);

  // Step 4: Moments Gallery
  const [moments, setMoments] = useState([]);
  const [uploadingMoments, setUploadingMoments] = useState([]);
  const [deletingMomentIds, setDeletingMomentIds] = useState({});
  const galleryInputRef = useRef(null);
  const uploadingPreviewsRef = useRef(new Set());

  // Step 5: Greetings, Music & Gifts
  const [quote, setQuote] = useState({ content: "", source: "" });
  const [blessing, setBlessing] = useState({ type: "prayer", content: "" });
  const [footerQuote, setFooterQuote] = useState({ type: "footer_quote", content: "" });
  const [music, setMusic] = useState({ title: "", artist: "", url: "", autoplay: true });
  const [musicType, setMusicType] = useState("default"); // "default" | "upload"
  const [musicFile, setMusicFile] = useState(null);
  const [musicPreviewUrl, setMusicPreviewUrl] = useState("");
  const [savedMusicUrl, setSavedMusicUrl] = useState("");
  const [musicError, setMusicError] = useState("");
  const [musicUpload, setMusicUpload] = useState(null); // { fileName, fileSizeMb, progress, status: 'uploading' | 'done' | 'error', error }
  const musicInputRef = useRef(null);
  const [defaultMusicList, setDefaultMusicList] = useState([]);
  const [defaultBlessingsList, setDefaultBlessingsList] = useState([]);
  const [defaultQuotesList, setDefaultQuotesList] = useState([]);
  const [defaultCoverQuotesList, setDefaultCoverQuotesList] = useState([]);
  const [blessingDropdownOpen, setBlessingDropdownOpen] = useState(false);
  const [quoteDropdownOpen, setQuoteDropdownOpen] = useState(false);
  const [musicDropdownOpen, setMusicDropdownOpen] = useState(false);
  const [coverQuoteDropdownOpen, setCoverQuoteDropdownOpen] = useState(false);
  const [gift, setGift] = useState({ title: "Titip Hadiah", message: "", shipping_address: "" });
  const [bankAccounts, setBankAccounts] = useState([]);
  const [newBank, setNewBank] = useState({ bank_name: "", account_number: "", account_holder: "", notes: "" });

  // Load semua default list sekaligus
  useEffect(() => {
    const BASE = `/api/invitations`;
    const load = (path, setter) =>
      fetch(`${BASE}/${path}`).then(r => r.json()).then(res => { if (res.success) setter(res.data); }).catch(() => {});
    load('default-blessings', setDefaultBlessingsList);
    load('default-quotes', setDefaultQuotesList);
    load('default-cover-quotes', setDefaultCoverQuotesList);
  }, []);

  const isAqiqah = slug?.includes("aqiqah") || invitationData?.template_slug?.includes("aqiqah") || invitationData?.category === "aqiqah";
  const isKhitan = slug?.includes("khitan") || invitationData?.template_slug?.includes("khitan") || invitationData?.category === "khitan";
  const invitationCategory = isAqiqah ? "aqiqah" : isKhitan ? "khitan" : (invitationData?.category || "wedding");

  useEffect(() => {
    const fetchMusic = async () => {
      try {
        const res = await fetch(`/api/invitations/default-music?category=${invitationCategory}`);
        const data = await res.json();
        if (data.success) {
          setDefaultMusicList(data.data || []);
        }
      } catch (err) {
        console.error("Failed to load category music", err);
      }
    };
    fetchMusic();
  }, [invitationCategory]);

  // Revoke local audio preview blob URL on replace or unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      if (musicPreviewUrl && musicPreviewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(musicPreviewUrl);
      }
    };
  }, [musicPreviewUrl]);

  // Revoke any remaining local gallery preview blob URLs on unmount
  useEffect(() => {
    const previews = uploadingPreviewsRef.current;
    return () => {
      previews.forEach((url) => URL.revokeObjectURL(url));
      previews.clear();
    };
  }, []);

  // Revoke story upload preview blob URL on replace or unmount
  useEffect(() => {
    return () => {
      if (storyUpload?.previewUrl && storyUpload.previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(storyUpload.previewUrl);
      }
    };
  }, [storyUpload?.previewUrl]);

  // Revoke groom/child photo upload preview blob URL on replace or unmount
  useEffect(() => {
    return () => {
      if (groomPhotoUpload?.previewUrl && groomPhotoUpload.previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(groomPhotoUpload.previewUrl);
      }
    };
  }, [groomPhotoUpload?.previewUrl]);

  // Revoke bride photo upload preview blob URL on replace or unmount
  useEffect(() => {
    return () => {
      if (bridePhotoUpload?.previewUrl && bridePhotoUpload.previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(bridePhotoUpload.previewUrl);
      }
    };
  }, [bridePhotoUpload?.previewUrl]);

  const handleGroomPhotoSelected = async (e) => {
    const file = e.target.files?.[0];
    if (groomPhotoInputRef.current) groomPhotoInputRef.current.value = "";
    if (!file) return;

    const ext = file.name.toLowerCase();
    const isImage =
      file.type.startsWith("image/") ||
      ext.endsWith(".jpg") ||
      ext.endsWith(".jpeg") ||
      ext.endsWith(".png") ||
      ext.endsWith(".webp");

    if (!isImage) {
      showToast("Format foto harus gambar (JPG, PNG, atau WEBP).");
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setGroomPhotoUpload({
      previewUrl,
      progress: 0,
      status: "compressing",
      error: ""
    });

    try {
      const compressedFile = await compressImage(file);
      setGroomPhotoUpload(prev => (prev ? { ...prev, status: "uploading", progress: 5 } : null));

      await new Promise((resolve) => {
        const formData = new FormData();
        formData.append("photo", compressedFile);
        if (groom.full_name) formData.append("full_name", groom.full_name);
        if (groom.nickname) formData.append("nickname", groom.nickname);
        if (groom.father_name) formData.append("father_name", groom.father_name);
        if (groom.mother_name) formData.append("mother_name", groom.mother_name);

        const xhr = new XMLHttpRequest();
        xhr.open("PUT", `/api/invitations/${weddingId}/bride-groom/groom`);
        xhr.setRequestHeader("Authorization", `Bearer ${token}`);

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const pct = Math.min(99, Math.max(5, Math.round((event.loaded / event.total) * 100)));
            setGroomPhotoUpload(prev => (prev ? { ...prev, status: "uploading", progress: pct } : null));
          }
        };

        xhr.onload = () => {
          let result = {};
          try {
            result = JSON.parse(xhr.responseText || "{}");
          } catch (err) {}

          if (xhr.status >= 200 && xhr.status < 300 && result.success && result.data?.photo_url) {
            const uploadedUrl = result.data.photo_url;
            setGroomPhotoUpload(prev => (prev ? { ...prev, status: "done", progress: 100 } : null));
            setTimeout(() => {
              setGroom(prev => ({ ...prev, photo_url: uploadedUrl }));
              setGroomPreview(uploadedUrl);
              setGroomFile(null);
              setGroomPhotoUpload(null);
              showToast("Foto berhasil diunggah.");
            }, 250);
          } else {
            setGroomPhotoUpload(prev =>
              prev ? { ...prev, status: "error", error: result.message || "Gagal mengunggah foto." } : null
            );
          }
          resolve();
        };

        xhr.onerror = () => {
          setGroomPhotoUpload(prev =>
            prev ? { ...prev, status: "error", error: "Koneksi terputus saat mengunggah." } : null
          );
          resolve();
        };

        xhr.send(formData);
      });
    } catch (err) {
      console.error("Groom/child photo upload error:", err);
      setGroomPhotoUpload(prev => (prev ? { ...prev, status: "error", error: "Gagal memproses foto." } : null));
    }
  };

  const handleRemoveGroomPhoto = async () => {
    if (groomPhotoUpload) {
      setGroomPhotoUpload(null);
      return;
    }
    setGroomFile(null);
    setGroomPreview(null);
    setGroom(prev => ({ ...prev, photo_url: "" }));
    if (groomPhotoInputRef.current) groomPhotoInputRef.current.value = "";

    if (weddingId) {
      try {
        const formData = new FormData();
        formData.append("photo_url", "");
        await fetch(`/api/invitations/${weddingId}/bride-groom/groom`, {
          method: "PUT",
          headers: { "Authorization": `Bearer ${token}` },
          body: formData
        });
        showToast("Foto berhasil dihapus.");
      } catch (err) {
        console.error("Failed to remove photo:", err);
      }
    }
  };

  const handleBridePhotoSelected = async (e) => {
    const file = e.target.files?.[0];
    if (bridePhotoInputRef.current) bridePhotoInputRef.current.value = "";
    if (!file) return;

    const ext = file.name.toLowerCase();
    const isImage =
      file.type.startsWith("image/") ||
      ext.endsWith(".jpg") ||
      ext.endsWith(".jpeg") ||
      ext.endsWith(".png") ||
      ext.endsWith(".webp");

    if (!isImage) {
      showToast("Format foto harus gambar (JPG, PNG, atau WEBP).");
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setBridePhotoUpload({
      previewUrl,
      progress: 0,
      status: "compressing",
      error: ""
    });

    try {
      const compressedFile = await compressImage(file);
      setBridePhotoUpload(prev => (prev ? { ...prev, status: "uploading", progress: 5 } : null));

      await new Promise((resolve) => {
        const formData = new FormData();
        formData.append("photo", compressedFile);
        if (bride.full_name) formData.append("full_name", bride.full_name);
        if (bride.nickname) formData.append("nickname", bride.nickname);
        if (bride.father_name) formData.append("father_name", bride.father_name);
        if (bride.mother_name) formData.append("mother_name", bride.mother_name);

        const xhr = new XMLHttpRequest();
        xhr.open("PUT", `/api/invitations/${weddingId}/bride-groom/bride`);
        xhr.setRequestHeader("Authorization", `Bearer ${token}`);

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const pct = Math.min(99, Math.max(5, Math.round((event.loaded / event.total) * 100)));
            setBridePhotoUpload(prev => (prev ? { ...prev, status: "uploading", progress: pct } : null));
          }
        };

        xhr.onload = () => {
          let result = {};
          try {
            result = JSON.parse(xhr.responseText || "{}");
          } catch (err) {}

          if (xhr.status >= 200 && xhr.status < 300 && result.success && result.data?.photo_url) {
            const uploadedUrl = result.data.photo_url;
            setBridePhotoUpload(prev => (prev ? { ...prev, status: "done", progress: 100 } : null));
            setTimeout(() => {
              setBride(prev => ({ ...prev, photo_url: uploadedUrl }));
              setBridePreview(uploadedUrl);
              setBrideFile(null);
              setBridePhotoUpload(null);
              showToast("Foto mempelai wanita berhasil diunggah.");
            }, 250);
          } else {
            setBridePhotoUpload(prev =>
              prev ? { ...prev, status: "error", error: result.message || "Gagal mengunggah foto." } : null
            );
          }
          resolve();
        };

        xhr.onerror = () => {
          setBridePhotoUpload(prev =>
            prev ? { ...prev, status: "error", error: "Koneksi terputus saat mengunggah." } : null
          );
          resolve();
        };

        xhr.send(formData);
      });
    } catch (err) {
      console.error("Bride photo upload error:", err);
      setBridePhotoUpload(prev => (prev ? { ...prev, status: "error", error: "Gagal memproses foto." } : null));
    }
  };

  const handleRemoveBridePhoto = async () => {
    if (bridePhotoUpload) {
      setBridePhotoUpload(null);
      return;
    }
    setBrideFile(null);
    setBridePreview(null);
    setBride(prev => ({ ...prev, photo_url: "" }));
    if (bridePhotoInputRef.current) bridePhotoInputRef.current.value = "";

    if (weddingId) {
      try {
        const formData = new FormData();
        formData.append("photo_url", "");
        await fetch(`/api/invitations/${weddingId}/bride-groom/bride`, {
          method: "PUT",
          headers: { "Authorization": `Bearer ${token}` },
          body: formData
        });
        showToast("Foto mempelai wanita berhasil dihapus.");
      } catch (err) {
        console.error("Failed to remove bride photo:", err);
      }
    }
  };

  const handleMusicFileChange = (e) => {
    const file = e.target.files?.[0];
    setMusicError("");
    if (!file) return;

    const hasMp3Ext = file.name.toLowerCase().endsWith(".mp3");
    if (!hasMp3Ext) {
      setMusicError("Format file tidak valid. Hanya file dengan ekstensi .mp3 yang diperbolehkan.");
      e.target.value = "";
      return;
    }

    if (file.size > MAX_MUSIC_SIZE_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
      setMusicError(`Ukuran file terlalu besar (${sizeMb} MB). Maksimal ${MAX_MUSIC_SIZE_MB} MB.`);
      e.target.value = "";
      return;
    }

    if (!weddingId) {
      setMusicError("Data undangan belum siap. Coba muat ulang halaman.");
      e.target.value = "";
      return;
    }

    const cleanTitle = file.name.replace(/\.mp3$/i, "");
    const fileSizeMb = (file.size / (1024 * 1024)).toFixed(2);
    const preview = URL.createObjectURL(file);
    setMusicFile(file);
    setMusicPreviewUrl(preview);
    setMusicUpload({
      fileName: file.name,
      fileSizeMb,
      progress: 5,
      status: "uploading",
      error: ""
    });

    const musicForm = new FormData();
    musicForm.append("music", file);
    musicForm.append("title", cleanTitle);
    musicForm.append("artist", "Custom Audio");
    musicForm.append("autoplay", "true");
    if (savedMusicUrl) {
      musicForm.append("previous_url", savedMusicUrl);
    }

    const xhr = new XMLHttpRequest();
    xhr.open("PUT", `/api/invitations/${weddingId}/music`);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const pct = Math.min(99, Math.max(5, Math.round((event.loaded / event.total) * 100)));
        setMusicUpload(prev => (prev ? { ...prev, progress: pct, status: "uploading" } : null));
      }
    };

    xhr.onload = () => {
      let result = {};
      try {
        result = JSON.parse(xhr.responseText || "{}");
      } catch (err) {}

      if (xhr.status >= 200 && xhr.status < 300 && result.success && result.data?.url) {
        const uploadedMusic = {
          title: result.data.title || cleanTitle,
          artist: result.data.artist || "Custom Audio",
          url: result.data.url,
          autoplay: true
        };
        setMusicUpload(prev => (prev ? { ...prev, progress: 100, status: "done" } : null));
        setTimeout(() => {
          setMusic(uploadedMusic);
          setSavedMusicUrl(uploadedMusic.url);
          setMusicFile(null);
          setMusicPreviewUrl("");
          setMusicUpload(null);
          if (musicInputRef.current) musicInputRef.current.value = "";
          sessionStorage.setItem(`draft_music_${slug}`, JSON.stringify(uploadedMusic));
          showToast("Lagu MP3 berhasil diunggah.");
        }, 300);
      } else {
        const errMsg = result.message || `Gagal mengunggah file MP3. Pastikan ekstensi .mp3 dan maksimal ${MAX_MUSIC_SIZE_MB} MB.`;
        setMusicError(errMsg);
        setMusicUpload(prev => (prev ? { ...prev, status: "error", error: errMsg } : null));
        setMusicFile(null);
        setMusicPreviewUrl("");
        if (musicInputRef.current) musicInputRef.current.value = "";
      }
    };

    xhr.onerror = () => {
      const errMsg = "Koneksi terputus saat mengunggah file MP3.";
      setMusicError(errMsg);
      setMusicUpload(prev => (prev ? { ...prev, status: "error", error: errMsg } : null));
      setMusicFile(null);
      setMusicPreviewUrl("");
      if (musicInputRef.current) musicInputRef.current.value = "";
    };

    xhr.send(musicForm);
  };

  const handleCancelPendingMusic = () => {
    setMusicFile(null);
    setMusicPreviewUrl("");
    setMusicUpload(null);
    setMusicError("");
    if (musicInputRef.current) musicInputRef.current.value = "";
    if (invitationData?.music) {
      setMusic(invitationData.music);
    } else {
      setMusic({ title: "", artist: "", url: "", autoplay: true });
    }
  };

  const handleClearCustomMusic = async () => {
    const prevUrl = savedMusicUrl || music.url || "";
    setMusicFile(null);
    setMusicPreviewUrl("");
    setMusicUpload(null);
    setMusicError("");
    if (musicInputRef.current) musicInputRef.current.value = "";
    setMusic({ title: "", artist: "", url: "", autoplay: true });
    setSavedMusicUrl("");
    sessionStorage.removeItem(`draft_music_${slug}`);

    if (weddingId && prevUrl) {
      try {
        await fetch(`/api/invitations/${weddingId}/music`, {
          method: "PUT",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
          body: JSON.stringify({
            title: "",
            artist: "",
            url: "",
            autoplay: false,
            previous_url: prevUrl
          })
        });
        showToast("Lagu berhasil dihapus.");
      } catch (err) {
        console.error("Failed to remove music:", err);
      }
    }
  };

  // Load draft invitation data from backend
  useEffect(() => {
    const fetchDraft = async () => {
      try {
        const response = await fetch(`/api/invitations/${slug}`);
        const result = await response.json();

        if (response.ok && result.success) {
          const inv = result.data;
          setInvitationData(inv);
          setWeddingId(inv.id);

          const isAqiqahInit = slug?.includes("aqiqah") || inv.template_slug?.includes("aqiqah") || inv.category === "aqiqah";
          const isKhitanInit = slug?.includes("khitan") || inv.template_slug?.includes("khitan") || inv.category === "khitan";

          if (inv.template_is_premium === 0 && !isAqiqahInit && !isKhitanInit) {
            setGroomPhotoType("avatar");
            setBridePhotoType("avatar");
          }
          if (isKhitanInit) {
            setMusicType("upload");
          }

          // Populate step 1
          const groomData = inv.bride_groom?.find(p => p.type === "groom") || inv.bride_groom?.[0];
          const brideData = inv.bride_groom?.find(p => p.type === "bride") || inv.bride_groom?.[1];

          if (groomData || inv.groom_name || inv.groomName) {
            setGroom({
              full_name: capitalizeName(groomData?.full_name || inv.groom_name || inv.groomName || inv.title || ""),
              nickname: capitalizeName(groomData?.nickname || inv.bride_name || inv.brideName || (groomData?.full_name ? groomData.full_name.split(' ')[0] : "")),
              father_name: capitalizeName(groomData?.father_name || brideData?.father_name || inv.father_name || inv.fatherName || ""),
              mother_name: capitalizeName(groomData?.mother_name || brideData?.mother_name || inv.mother_name || inv.motherName || ""),
              address: groomData?.address || "",
              instagram_username: groomData?.instagram_username || "",
              photo_url: groomData?.photo_url || ""
            });
            if (groomData?.photo_url) {
              setGroomPreview(`${groomData.photo_url}`);
              if (groomData.photo_url.startsWith("/uploads/default_avatars/")) {
                setGroomPhotoType("avatar");
              }
            }
          }

          if (brideData) {
            setBride({
              full_name: capitalizeName(brideData.full_name || ""),
              nickname: capitalizeName(brideData.nickname || ""),
              father_name: capitalizeName(brideData.father_name || ""),
              mother_name: capitalizeName(brideData.mother_name || ""),
              address: brideData.address || "",
              instagram_username: brideData.instagram_username || "",
              photo_url: brideData.photo_url || ""
            });
            if (brideData.photo_url) {
              setBridePreview(`${brideData.photo_url}`);
              if (brideData.photo_url.startsWith("/uploads/default_avatars/")) {
                setBridePhotoType("avatar");
              }
            }
          }

          // Populate step 2
          const isAqiqahType = slug?.includes("aqiqah") || inv.template_slug?.includes("aqiqah");
          const isKhitanType = slug?.includes("khitan") || inv.template_slug?.includes("khitan");
          // For aqiqah: prefer "Tasyakuran & Aqiqah"; for khitan: prefer "Tasyakuran Khitanan"; for wedding: prefer "Akad Nikah"
          const akadData = isAqiqahType
            ? (inv.schedules?.find(s => s.event_name === "Tasyakuran & Aqiqah")
                || inv.schedules?.find(s => s.event_address || s.address || s.location)
                || inv.schedules?.[0])
            : isKhitanType
              ? (inv.schedules?.find(s => s.event_name === "Tasyakuran Khitanan")
                  || inv.schedules?.find(s => s.event_address || s.address || s.location)
                  || inv.schedules?.[0])
              : (inv.schedules?.find(s => s.event_name === "Akad Nikah")
                  || inv.schedules?.find(s => s.event_address || s.address || s.location)
                  || inv.schedules?.[0]
                  || inv);

          let addressVal = akadData?.event_address || akadData?.address || akadData?.location || inv.event_address || inv.address || inv.location || "";
          let mapsVal = akadData?.google_map_link || akadData?.google_maps_link || akadData?.maps_url || inv.google_map_link || inv.google_maps_link || inv.maps_url || "";
          let dateVal = akadData?.event_date ? akadData.event_date.split("T")[0] : (inv.event_date ? inv.event_date.split("T")[0] : "");
          let timeVal = normalizeTime(akadData?.start_time || inv.start_time || "");
          let endTimeVal = normalizeTime(akadData?.end_time || inv.end_time || "");

          // Fallback to sessionStorage if empty
          const cachedAkad = sessionStorage.getItem(`draft_akad_${slug}`);
          if (cachedAkad && (!addressVal || !mapsVal || !endTimeVal)) {
            try {
              const parsed = JSON.parse(cachedAkad);
              if (!addressVal && parsed.event_address) addressVal = parsed.event_address;
              if (!mapsVal && parsed.google_map_link) mapsVal = parsed.google_map_link;
              if (!dateVal && parsed.event_date) dateVal = parsed.event_date;
              if (!timeVal && parsed.start_time) timeVal = normalizeTime(parsed.start_time);
              if (!endTimeVal && parsed.end_time) endTimeVal = normalizeTime(parsed.end_time);
            } catch (e) {}
          }

          setAkad({
            event_address: addressVal,
            google_map_link: mapsVal,
            event_date: dateVal,
            start_time: timeVal,
            end_time: endTimeVal
          });

          const resepsiData = inv.schedules?.find(s => s.event_name === "Resepsi");
          if (resepsiData) {
            let resepsiEndVal = normalizeTime(resepsiData.end_time || "");
            const cachedResepsi = sessionStorage.getItem(`draft_resepsi_${slug}`);
            if (cachedResepsi && !resepsiEndVal) {
              try {
                const parsed = JSON.parse(cachedResepsi);
                if (parsed.end_time) resepsiEndVal = normalizeTime(parsed.end_time);
              } catch (e) {}
            }
            setHasResepsi(true);
            setResepsi({
              event_address: resepsiData.event_address || "",
              google_map_link: resepsiData.google_map_link || "",
              event_date: resepsiData.event_date ? resepsiData.event_date.split("T")[0] : "",
              start_time: normalizeTime(resepsiData.start_time || ""),
              end_time: resepsiEndVal
            });
          }

          // Populate step 3
          if (inv.love_stories) setStories(inv.love_stories);

          // Populate step 4
          if (inv.moments) setMoments(inv.moments);

          // Populate step 5
          const isAqiqahDraft = slug?.includes("aqiqah") || inv.template_slug?.includes("aqiqah") || inv.category === "aqiqah";
          const isKhitanDraft = slug?.includes("khitan") || inv.template_slug?.includes("khitan") || inv.category === "khitan";
          if (inv.quotes && inv.quotes.length > 0) {
            setQuote(inv.quotes[0]);
          } else if (isAqiqahDraft) {
            setQuote({
              content: "“Setiap anak tergadai (tergadaikan) dengan aqiqahnya. Disembelihkan (hewan) untuknya pada hari ketujuh, dicukur rambutnya, dan diberi nama.”",
              source: "(HR. An-Nasa’i & Tirmidzi)"
            });
          } else if (isKhitanDraft) {
            setQuote({
              content: "“الْفِطْرَةُ خَمْسٌ: الْخِتَانُ وَالاِسْتِحْدَادُ وَقَصُّ الشَّارِبِ وَقَلْمُ الأَظْفَارِ وَنَتْفُ الإِبْطِ”\n\n- Fitrah itu ada lima: khitan, mencukur bulu kemaluan, memotong kumis, memotong kuku, dan mencabut bulu ketiak.",
              source: "(HR. Bukhari no. 5889 & Muslim no. 257)"
            });
          }

          if (inv.blessings && inv.blessings.length > 0) {
            const prayerBlessing = inv.blessings.find(b => b.type === "prayer");
            if (prayerBlessing) setBlessing(prayerBlessing);
            const footerQuoteBlessing = inv.blessings?.find(b => b.type === "footer_quote");
            if (footerQuoteBlessing) setFooterQuote(footerQuoteBlessing);
          }
          if (inv.music) {
            setMusic(inv.music);
            const loadedUrl = inv.music.url || "";
            setSavedMusicUrl(loadedUrl);
            if (isCustomMusicUrl(loadedUrl)) {
              setMusicType("upload");
            }
          }
          const defaultAqiqahGiftMsg = "Doa Restu Anda merupakan karunia yang sangat berarti bagi kami. Namun jika memberi adalah ungkapan tanda kasih Anda, Anda dapat memberi kado secara cashless.";

          const isChildDraft = isAqiqahDraft || isKhitanDraft;
          const defaultChildGiftTitle = isAqiqahDraft ? "🎁 Hadiah & Rekening" : "🎁 Hadiah & Rekening (Opsional)";
          if (inv.gifts && inv.gifts.length > 0) {
            const loadedGiftTitle = inv.gifts[0].title || (isChildDraft ? defaultChildGiftTitle : "Titip Hadiah");
            setGift({
              title: isAqiqahDraft ? loadedGiftTitle.replace(/\s*\(opsional\)\s*/gi, "").trim() : loadedGiftTitle,
              message: inv.gifts[0].message || (isChildDraft ? defaultAqiqahGiftMsg : ""),
              shipping_address: inv.gifts[0].shipping_address || ""
            });
            if (inv.gifts[0].bank_accounts) setBankAccounts(inv.gifts[0].bank_accounts);
          } else if (isChildDraft) {
            setGift({
              title: defaultChildGiftTitle,
              message: defaultAqiqahGiftMsg,
              shipping_address: ""
            });
          }

          // Calculate initial max unlocked step based on database customize progress
          let initialMax = 1;
          if (groomData?.nickname || groomData?.father_name || isChildDraft) {
            initialMax = 2;
          }
          if (initialMax >= 2 && (akadData?.event_address || isChildDraft)) {
            initialMax = 6; // Unlock all steps for Aqiqah/Khitan or when schedule exists
          }
          setMaxUnlockedStep(initialMax);
        } else {
          alert("Undangan tidak ditemukan.");
          navigate("/templates");
        }
      } catch (err) {
        console.error("Error loading draft", err);
        alert("Gagal terhubung dengan server.");
      } finally {
        setLoading(false);
      }
    };
    fetchDraft();
  }, [slug, navigate]);

  // Re-fetch full data to refresh the states
  const refreshData = async () => {
    try {
      const response = await fetch(`/api/invitations/${slug}`);
      const result = await response.json();
      if (response.ok && result.success) {
        const inv = result.data;
        setInvitationData(inv);
        const isAqiqahTypeR = slug?.includes("aqiqah") || inv.template_slug?.includes("aqiqah");
        const akadData = isAqiqahTypeR
          ? (inv.schedules?.find(s => s.event_name === "Tasyakuran & Aqiqah")
              || inv.schedules?.find(s => s.event_address || s.address || s.location)
              || inv.schedules?.[0] || inv)
          : (inv.schedules?.find(s => s.event_name === "Akad Nikah")
              || inv.schedules?.find(s => s.event_address || s.address || s.location)
              || inv.schedules?.[0] || inv);
        if (akadData) {
          let refreshedEndTime = normalizeTime(akadData.end_time || inv.end_time || "");
          const cachedAkad = sessionStorage.getItem(`draft_akad_${slug}`);
          if (cachedAkad && !refreshedEndTime) {
            try {
              const parsed = JSON.parse(cachedAkad);
              if (parsed.end_time) refreshedEndTime = normalizeTime(parsed.end_time);
            } catch (e) {}
          }
          setAkad({
            event_address: akadData.event_address || akadData.address || akadData.location || inv.event_address || inv.address || "",
            google_map_link: akadData.google_map_link || akadData.google_maps_link || akadData.maps_url || inv.google_map_link || inv.google_maps_link || "",
            event_date: akadData.event_date ? akadData.event_date.split("T")[0] : (inv.event_date ? inv.event_date.split("T")[0] : ""),
            start_time: normalizeTime(akadData.start_time || inv.start_time || ""),
            end_time: refreshedEndTime
          });
        }
        const resepsiData = inv.schedules?.find(s => s.event_name === "Resepsi");
        if (resepsiData) {
          let refreshedResepsiEnd = normalizeTime(resepsiData.end_time || "");
          const cachedResepsi = sessionStorage.getItem(`draft_resepsi_${slug}`);
          if (cachedResepsi && !refreshedResepsiEnd) {
            try {
              const parsed = JSON.parse(cachedResepsi);
              if (parsed.end_time) refreshedResepsiEnd = normalizeTime(parsed.end_time);
            } catch (e) {}
          }
          setHasResepsi(true);
          setResepsi({
            event_address: resepsiData.event_address || "",
            google_map_link: resepsiData.google_map_link || "",
            event_date: resepsiData.event_date ? resepsiData.event_date.split("T")[0] : "",
            start_time: normalizeTime(resepsiData.start_time || ""),
            end_time: refreshedResepsiEnd
          });
        }
        if (inv.love_stories) {
          setStories(inv.love_stories);
        }
        if (inv.moments) {
          setMoments(inv.moments);
        }
        if (inv.music) {
          setMusic(inv.music);
          setSavedMusicUrl(inv.music.url || "");
        }
        if (inv.gifts && inv.gifts.length > 0) {
          setGift({
            title: inv.gifts[0].title || "Titip Hadiah",
            message: inv.gifts[0].message || "",
            shipping_address: inv.gifts[0].shipping_address || ""
          });
          if (inv.gifts[0].bank_accounts) {
            setBankAccounts(inv.gifts[0].bank_accounts);
          }
        }
      }
    } catch (err) {
      console.error("Error refreshing data", err);
    }
  };

  // Handle Step 1 Save
  const handleSaveStep1 = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      // 1. Groom / Child
      const groomForm = new FormData();
      groomForm.append("full_name", capitalizeName(groom.full_name.trim()));
      groomForm.append("nickname", capitalizeName(groom.nickname.trim()));
      groomForm.append("father_name", capitalizeName(groom.father_name.trim()));
      groomForm.append("mother_name", capitalizeName(groom.mother_name.trim()));
      groomForm.append("address", groom.address);
      groomForm.append("instagram_username", groom.instagram_username);
      if ((groomPhotoType === "upload" || isAqiqah || isKhitan) && groomFile) {
        const compressedGroomFile = await compressImage(groomFile);
        groomForm.append("photo", compressedGroomFile);
      } else if (groom.photo_url) {
        groomForm.append("photo_url", groom.photo_url);
      }

      await fetch(`/api/invitations/${weddingId}/bride-groom/groom`, {
        method: "PUT",
        headers: { "Authorization": `Bearer ${token}` },
        body: groomForm
      });

      // 2. Bride (Wedding only)
      if (!isAqiqah && !isKhitan) {
        const brideForm = new FormData();
        brideForm.append("full_name", capitalizeName(bride.full_name.trim()));
        brideForm.append("nickname", capitalizeName(bride.nickname.trim()));
        brideForm.append("father_name", capitalizeName(bride.father_name.trim()));
        brideForm.append("mother_name", capitalizeName(bride.mother_name.trim()));
        brideForm.append("address", bride.address);
        brideForm.append("instagram_username", bride.instagram_username);
        if (bridePhotoType === "upload" && brideFile) {
          const compressedBrideFile = await compressImage(brideFile);
          brideForm.append("photo", compressedBrideFile);
        } else if (bride.photo_url) {
          brideForm.append("photo_url", bride.photo_url);
        }

        await fetch(`/api/invitations/${weddingId}/bride-groom/bride`, {
          method: "PUT",
          headers: { "Authorization": `Bearer ${token}` },
          body: brideForm
        });
      }

      await refreshData();
      setActiveStep(2);
      setMaxUnlockedStep(prev => Math.max(prev, 2));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      console.error(err);
      alert("Gagal menyimpan data mempelai.");
    } finally {
      setSaving(false);
    }
  };

  // Handle Step 2 Save
  const handleSaveStep2 = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      sessionStorage.setItem(`draft_akad_${slug}`, JSON.stringify(akad));
      if (!isAqiqah && !isKhitan && hasResepsi) {
        sessionStorage.setItem(`draft_resepsi_${slug}`, JSON.stringify(resepsi));
      } else {
        sessionStorage.removeItem(`draft_resepsi_${slug}`);
      }

      const mainSchedule = {
        event_name: isAqiqah ? "Tasyakuran & Aqiqah" : isKhitan ? "Tasyakuran Khitanan" : "Akad Nikah",
        event_address: akad.event_address,
        address: akad.event_address,
        location: akad.event_address,
        google_map_link: akad.google_map_link,
        google_maps_link: akad.google_map_link,
        maps_url: akad.google_map_link,
        event_date: akad.event_date,
        start_time: akad.start_time,
        end_time: akad.end_time || null
      };
      const schedules = [mainSchedule];

      if (!isAqiqah && !isKhitan && hasResepsi) {
        schedules.push({
          event_name: "Resepsi",
          event_address: resepsi.event_address,
          address: resepsi.event_address,
          location: resepsi.event_address,
          google_map_link: resepsi.google_map_link,
          google_maps_link: resepsi.google_map_link,
          maps_url: resepsi.google_map_link,
          event_date: resepsi.event_date,
          start_time: resepsi.start_time,
          end_time: resepsi.end_time || null
        });
      }

      const targetId = weddingId || invitationData?.id;
      if (targetId) {
        await Promise.allSettled([
          fetch(`/api/invitations/${targetId}/event-schedules`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
            body: JSON.stringify({ schedules, event_schedules: schedules, event_address: akad.event_address, google_map_link: akad.google_map_link, event_date: akad.event_date, start_time: akad.start_time, end_time: akad.end_time || null })
          }),
          fetch(`/api/invitations/${targetId}/schedules`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
            body: JSON.stringify({ schedules, event_schedules: schedules, event_address: akad.event_address, google_map_link: akad.google_map_link, event_date: akad.event_date, start_time: akad.start_time, end_time: akad.end_time || null })
          }),
          fetch(`/api/invitations/${targetId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
            body: JSON.stringify({ event_address: akad.event_address, google_map_link: akad.google_map_link, event_date: akad.event_date, start_time: akad.start_time, end_time: akad.end_time || null })
          })
        ]);
      }

      await refreshData();
      setActiveStep(isAqiqah || isKhitan ? 4 : (isFree ? 5 : 3));
      setMaxUnlockedStep(prev => Math.max(prev, 6));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      console.error(err);
      alert("Gagal menyimpan jadwal acara.");
    } finally {
      setSaving(false);
    }
  };

  // Handle Step 3 Instant Story Photo Upload with Progress
  const handleStoryPhotoSelected = async (e) => {
    const file = e.target.files?.[0];
    if (storyPhotoInputRef.current) storyPhotoInputRef.current.value = "";
    if (!file) return;

    const ext = file.name.toLowerCase();
    const isImage =
      file.type.startsWith("image/") ||
      ext.endsWith(".jpg") ||
      ext.endsWith(".jpeg") ||
      ext.endsWith(".png") ||
      ext.endsWith(".webp");

    if (!isImage) {
      showToast("Format foto cerita harus gambar (JPG, PNG, atau WEBP).");
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    const previousUnsavedUrl =
      newStory.photo_url && newStory.photo_url !== editingOriginalPhotoUrl
        ? newStory.photo_url
        : "";

    setStoryUpload({
      previewUrl,
      progress: 0,
      status: "compressing",
      error: ""
    });

    try {
      const compressedFile = await compressImage(file);
      setStoryUpload(prev => (prev ? { ...prev, status: "uploading", progress: 5 } : null));

      await new Promise((resolve) => {
        const formData = new FormData();
        formData.append("photo", compressedFile);
        if (previousUnsavedUrl) {
          formData.append("previous_url", previousUnsavedUrl);
        }

        const xhr = new XMLHttpRequest();
        xhr.open("POST", `/api/invitations/${weddingId}/love-stories/upload-photo`);
        xhr.setRequestHeader("Authorization", `Bearer ${token}`);

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const pct = Math.min(99, Math.max(5, Math.round((event.loaded / event.total) * 100)));
            setStoryUpload(prev => (prev ? { ...prev, status: "uploading", progress: pct } : null));
          }
        };

        xhr.onload = () => {
          let result = {};
          try {
            result = JSON.parse(xhr.responseText || "{}");
          } catch (err) {}

          if (xhr.status >= 200 && xhr.status < 300 && result.success && result.data?.photo_url) {
            const uploadedUrl = result.data.photo_url;
            setStoryUpload(prev => (prev ? { ...prev, status: "done", progress: 100 } : null));
            setTimeout(() => {
              setNewStory(prev => ({ ...prev, photo_url: uploadedUrl }));
              setStoryUpload(null);
            }, 250);
          } else {
            setStoryUpload(prev =>
              prev ? { ...prev, status: "error", error: result.message || "Gagal mengunggah foto cerita." } : null
            );
          }
          resolve();
        };

        xhr.onerror = () => {
          setStoryUpload(prev =>
            prev ? { ...prev, status: "error", error: "Koneksi terputus saat mengunggah." } : null
          );
          resolve();
        };

        xhr.send(formData);
      });
    } catch (err) {
      console.error("Story photo upload error:", err);
      setStoryUpload(prev => (prev ? { ...prev, status: "error", error: "Gagal memproses foto." } : null));
    }
  };

  const handleRemoveStoryPhoto = async () => {
    if (storyUpload) {
      setStoryUpload(null);
      return;
    }
    const currentUrl = newStory.photo_url;
    setNewStory(prev => ({ ...prev, photo_url: "" }));
    if (storyPhotoInputRef.current) storyPhotoInputRef.current.value = "";

    // If this photo is an unsaved temporary upload, clean it up on the server right away
    if (currentUrl && currentUrl !== editingOriginalPhotoUrl) {
      try {
        await fetch(`/api/invitations/${weddingId}/love-stories/upload-photo`, {
          method: "DELETE",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
          body: JSON.stringify({ photo_url: currentUrl })
        });
      } catch (err) {
        console.error("Failed to delete temp story photo:", err);
      }
    }
  };

  const handleStartEditStory = async (story) => {
    // Clean up any unsaved temp photo from previous form state before switching
    if (newStory.photo_url && newStory.photo_url !== editingOriginalPhotoUrl) {
      try {
        await fetch(`/api/invitations/${weddingId}/love-stories/upload-photo`, {
          method: "DELETE",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
          body: JSON.stringify({ photo_url: newStory.photo_url })
        });
      } catch (err) {}
    }

    setStoryUpload(null);
    setEditingStoryId(story.id);
    setEditingOriginalPhotoUrl(story.photo_url || "");
    setNewStory({
      title: story.title || "",
      story_date: story.story_date || "",
      description: story.description || "",
      photo_url: story.photo_url || ""
    });
    if (storyPhotoInputRef.current) storyPhotoInputRef.current.value = "";
    storyFormRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const handleCancelEditStory = async () => {
    if (newStory.photo_url && newStory.photo_url !== editingOriginalPhotoUrl) {
      try {
        await fetch(`/api/invitations/${weddingId}/love-stories/upload-photo`, {
          method: "DELETE",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
          body: JSON.stringify({ photo_url: newStory.photo_url })
        });
      } catch (err) {}
    }

    setEditingStoryId(null);
    setEditingOriginalPhotoUrl("");
    setStoryUpload(null);
    setNewStory({ title: "", story_date: "", description: "", photo_url: "" });
    if (storyPhotoInputRef.current) storyPhotoInputRef.current.value = "";
  };

  // Handle Step 3 Add or Update Story
  const handleSaveStory = async (e) => {
    e.preventDefault();
    if (!newStory.title.trim() || !newStory.description.trim()) {
      alert("Judul dan deskripsi cerita harus diisi");
      return;
    }
    if (storyUpload && (storyUpload.status === "compressing" || storyUpload.status === "uploading")) {
      showToast("Tunggu sampai foto selesai diunggah terlebih dahulu.");
      return;
    }

    setStoryLoading(true);
    try {
      if (editingStoryId) {
        const response = await fetch(`/api/invitations/love-stories/${editingStoryId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
          body: JSON.stringify({
            title: newStory.title,
            story_date: newStory.story_date,
            description: newStory.description,
            photo_url: newStory.photo_url || ""
          })
        });
        const result = await response.json();

        if (response.ok && result.success) {
          setStories(prev =>
            prev.map(s =>
              s.id === editingStoryId
                ? {
                    ...s,
                    title: newStory.title,
                    story_date: newStory.story_date,
                    description: newStory.description,
                    photo_url: newStory.photo_url || null
                  }
                : s
            )
          );
          setEditingStoryId(null);
          setEditingOriginalPhotoUrl("");
          setStoryUpload(null);
          setNewStory({ title: "", story_date: "", description: "", photo_url: "" });
          if (storyPhotoInputRef.current) storyPhotoInputRef.current.value = "";
          showToast("Cerita berhasil diperbarui.");
          await refreshData();
        } else {
          alert(result.message || "Gagal memperbarui cerita.");
        }
      } else {
        const response = await fetch(`/api/invitations/${weddingId}/love-stories`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
          body: JSON.stringify({
            title: newStory.title,
            story_date: newStory.story_date,
            description: newStory.description,
            order_index: stories.length,
            photo_url: newStory.photo_url || null
          })
        });
        const result = await response.json();

        if (response.ok && result.success) {
          setStories(prev => [...prev, result.data]);
          setStoryUpload(null);
          setNewStory({ title: "", story_date: "", description: "", photo_url: "" });
          if (storyPhotoInputRef.current) storyPhotoInputRef.current.value = "";
          showToast("Cerita berhasil ditambahkan.");
          await refreshData();
        } else {
          alert(result.message || "Gagal menambahkan cerita.");
        }
      }
    } catch (err) {
      console.error(err);
      alert(editingStoryId ? "Gagal memperbarui cerita." : "Gagal menambahkan cerita.");
    } finally {
      setStoryLoading(false);
    }
  };

  const handleDeleteStory = async (id) => {
    if (!window.confirm("Hapus cerita ini?")) return;
    try {
      await fetch(`/api/invitations/love-stories/${id}`, {
        method: "DELETE",
        headers: { "Authorization": `Bearer ${token}` }
      });
      setStories(prev => prev.filter(s => s.id !== id));
      if (editingStoryId === id) {
        setEditingStoryId(null);
        setEditingOriginalPhotoUrl("");
        setStoryUpload(null);
        setNewStory({ title: "", story_date: "", description: "", photo_url: "" });
      }
      showToast("Cerita berhasil dihapus.");
      await refreshData();
    } catch (err) {
      console.error(err);
    }
  };

  // Handle Step 4 Photo auto-upload with per-image progress
  const uploadSingleMoment = async (file, tempId, previewUrl) => {
    try {
      const compressedFile = await compressImage(file);
      setUploadingMoments(prev =>
        prev.map(item => item.tempId === tempId ? { ...item, status: "uploading", progress: 5 } : item)
      );

      await new Promise((resolve) => {
        const formData = new FormData();
        formData.append("photos", compressedFile);
        formData.append("type", "gallery");

        const xhr = new XMLHttpRequest();
        xhr.open("POST", `/api/invitations/${weddingId}/moments`);
        xhr.setRequestHeader("Authorization", `Bearer ${token}`);

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const pct = Math.min(99, Math.max(5, Math.round((event.loaded / event.total) * 100)));
            setUploadingMoments(prev =>
              prev.map(item => item.tempId === tempId ? { ...item, progress: pct, status: "uploading" } : item)
            );
          }
        };

        xhr.onload = () => {
          let result = {};
          try {
            result = JSON.parse(xhr.responseText || "{}");
          } catch (err) {}

          if (xhr.status >= 200 && xhr.status < 300 && result.success) {
            setUploadingMoments(prev =>
              prev.map(item => item.tempId === tempId ? { ...item, progress: 100, status: "done" } : item)
            );

            const createdMoment =
              result.moments?.[0] ||
              (result.data?.[0] ? { photo_url: result.data[0], type: "gallery" } : null);

            setTimeout(() => {
              URL.revokeObjectURL(previewUrl);
              uploadingPreviewsRef.current.delete(previewUrl);
              setUploadingMoments(prev => prev.filter(item => item.tempId !== tempId));
              if (createdMoment) {
                setMoments(prev => [...prev, createdMoment]);
              } else {
                refreshData();
              }
            }, 250);
          } else {
            setUploadingMoments(prev =>
              prev.map(item =>
                item.tempId === tempId
                  ? { ...item, status: "error", error: result.message || "Gagal mengunggah foto." }
                  : item
              )
            );
          }
          resolve();
        };

        xhr.onerror = () => {
          setUploadingMoments(prev =>
            prev.map(item =>
              item.tempId === tempId
                ? { ...item, status: "error", error: "Koneksi terputus saat mengunggah." }
                : item
            )
          );
          resolve();
        };

        xhr.send(formData);
      });
    } catch (err) {
      console.error("Upload moment error:", err);
      setUploadingMoments(prev =>
        prev.map(item =>
          item.tempId === tempId
            ? { ...item, status: "error", error: "Gagal memproses foto." }
            : item
        )
      );
    }
  };

  const handleGalleryFilesSelected = (e) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (galleryInputRef.current) galleryInputRef.current.value = "";
    if (selectedFiles.length === 0) return;

    const validFiles = selectedFiles.filter((file) => {
      const ext = file.name.toLowerCase();
      return (
        file.type.startsWith("image/") ||
        ext.endsWith(".jpg") ||
        ext.endsWith(".jpeg") ||
        ext.endsWith(".png") ||
        ext.endsWith(".webp")
      );
    });

    if (validFiles.length === 0) {
      showToast("Format file harus berupa gambar (JPG, PNG, atau WEBP).");
      return;
    }

    const activeCount = moments.length + uploadingMoments.filter(u => u.status !== "error").length;
    const remainingSlots = MAX_GALLERY_PHOTOS - activeCount;

    if (remainingSlots <= 0) {
      showToast(`Maksimal ${MAX_GALLERY_PHOTOS} foto galeri sudah tercapai. Hapus foto terlebih dahulu untuk mengganti.`);
      return;
    }

    let filesToUpload = validFiles;
    if (validFiles.length > remainingSlots) {
      filesToUpload = validFiles.slice(0, remainingSlots);
      showToast(`Maksimal ${MAX_GALLERY_PHOTOS} foto galeri. Hanya ${remainingSlots} foto pertama yang diunggah.`);
    }

    const newUploadItems = filesToUpload.map((file, idx) => {
      const tempId = `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`;
      const previewUrl = URL.createObjectURL(file);
      uploadingPreviewsRef.current.add(previewUrl);
      return {
        tempId,
        file,
        name: file.name,
        previewUrl,
        progress: 0,
        status: "compressing",
        error: ""
      };
    });

    setUploadingMoments(prev => [
      ...prev,
      ...newUploadItems.map(({ file, ...rest }) => rest)
    ]);

    newUploadItems.forEach((item) => {
      uploadSingleMoment(item.file, item.tempId, item.previewUrl);
    });
  };

  const handleDismissFailedUpload = (tempId) => {
    setUploadingMoments(prev => {
      const target = prev.find(item => item.tempId === tempId);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
        uploadingPreviewsRef.current.delete(target.previewUrl);
      }
      return prev.filter(item => item.tempId !== tempId);
    });
  };

  const handleDeleteMoment = async (moment) => {
    if (!moment?.id) {
      await refreshData();
      return;
    }
    setDeletingMomentIds(prev => ({ ...prev, [moment.id]: true }));
    try {
      const res = await fetch(`/api/invitations/${weddingId}/moments/${moment.id}`, {
        method: "DELETE",
        headers: { "Authorization": `Bearer ${token}` }
      });
      const result = await res.json().catch(() => ({}));
      if (res.ok && result.success) {
        setMoments(prev => prev.filter(m => m.id !== moment.id));
        showToast("Foto galeri berhasil dihapus.");
      } else {
        showToast(result.message || "Gagal menghapus foto.");
      }
    } catch (err) {
      console.error("Delete moment error:", err);
      showToast("Gagal terhubung ke server saat menghapus foto.");
    } finally {
      setDeletingMomentIds(prev => {
        const next = { ...prev };
        delete next[moment.id];
        return next;
      });
    }
  };

  // Handle Step 5 Save
  const handleSaveStep5 = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      // 1. Save Quotes
      if (quote.content) {
        await fetch(`/api/invitations/${weddingId}/quotes`, {
          method: "PUT",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
          body: JSON.stringify(quote)
        });
      }

      // 2. Save Blessings
      const blessingsToSave = [];
      if (blessing.content) {
        blessingsToSave.push({ type: "prayer", content: blessing.content });
      }
      if (footerQuote.content) {
        blessingsToSave.push({ type: "footer_quote", content: footerQuote.content });
      }
      if (blessingsToSave.length > 0) {
        await fetch(`/api/invitations/${weddingId}/blessings`, {
          method: "PUT",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
          body: JSON.stringify({ blessings: blessingsToSave })
        });
      }

      // 3. Save Music (allow for non-free templates AND khitan)
      if (!isFree || isKhitan) {
        if ((musicType === "upload" || isKhitan) && musicFile) {
          const musicForm = new FormData();
          musicForm.append("music", musicFile);
          musicForm.append("title", music.title || musicFile.name.replace(/\.mp3$/i, ""));
          musicForm.append("artist", music.artist || "Custom Audio");
          musicForm.append("autoplay", String(music.autoplay ?? true));
          if (savedMusicUrl) {
            musicForm.append("previous_url", savedMusicUrl);
          }

          const musicRes = await fetch(`/api/invitations/${weddingId}/music`, {
            method: "PUT",
            headers: { "Authorization": `Bearer ${token}` },
            body: musicForm
          });
          const musicJson = await musicRes.json().catch(() => ({}));
          if (!musicRes.ok) {
            const errMsg = musicJson.message || `Gagal mengunggah file MP3. Pastikan format MP3 dan maksimal ${MAX_MUSIC_SIZE_MB} MB.`;
            setMusicError(errMsg);
            alert(errMsg);
            return;
          }
          setMusicFile(null);
          setMusicPreviewUrl("");
          setMusicError("");
          if (musicInputRef.current) musicInputRef.current.value = "";
          if (musicJson.data?.url) {
            setMusic(musicJson.data);
            setSavedMusicUrl(musicJson.data.url);
            sessionStorage.setItem(`draft_music_${slug}`, JSON.stringify(musicJson.data));
          }
        } else if (music.url || savedMusicUrl) {
          const musicRes = await fetch(`/api/invitations/${weddingId}/music`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
            body: JSON.stringify({
              title: music.title || "",
              artist: music.artist || "",
              url: music.url || "",
              autoplay: music.url ? (music.autoplay ?? true) : false,
              previous_url: savedMusicUrl || ""
            })
          });
          if (!musicRes.ok) {
            const musicJson = await musicRes.json().catch(() => ({}));
            alert(musicJson.message || "Gagal menyimpan musik latar.");
            return;
          }
          setSavedMusicUrl(music.url || "");
          if (music.url) {
            sessionStorage.setItem(`draft_music_${slug}`, JSON.stringify(music));
          } else {
            sessionStorage.removeItem(`draft_music_${slug}`);
          }
        }
      }

      // 4. Save Gifts (auto-include filled newBank if user forgot to click "Tambah Rekening")
      let finalBankAccounts = [...bankAccounts];
      if (newBank.bank_name.trim() && newBank.account_number.trim() && newBank.account_holder.trim()) {
        finalBankAccounts = [...finalBankAccounts, { ...newBank }];
        setBankAccounts(finalBankAccounts);
        setNewBank({ bank_name: "", account_number: "", account_holder: "", notes: "" });
      }

      sessionStorage.setItem(`draft_gift_${slug}`, JSON.stringify({
        title: gift.title,
        message: gift.message,
        shipping_address: gift.shipping_address,
        bank_accounts: finalBankAccounts
      }));

      if (!isFree || isAqiqah || isKhitan) {
        const giftRes = await fetch(`/api/invitations/${weddingId}/gifts`, {
          method: "PUT",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
          body: JSON.stringify({
            title: gift.title,
            message: gift.message,
            shipping_address: gift.shipping_address,
            bank_accounts: finalBankAccounts
          })
        });
        if (!giftRes.ok) {
          const giftJson = await giftRes.json().catch(() => ({}));
          alert(giftJson.message || "Gagal menyimpan data hadiah & rekening.");
          return;
        }
      }

      await refreshData();
      
      if (isFree) {
        // Activate free template immediately
        await fetch(`/api/invitations/${weddingId}/activate-free`, {
          method: "POST",
          headers: { "Authorization": `Bearer ${token}` }
        });
        alert("Undangan gratis berhasil diaktifkan!");
        navigate("/dashboard");
      } else {
        setActiveStep(6);
        setMaxUnlockedStep(prev => Math.max(prev, 6));
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (err) {
      console.error(err);
      alert("Gagal menyimpan data pendukung.");
    } finally {
      setSaving(false);
    }
  };

  const handleAddBank = (e) => {
    e.preventDefault();
    if (!newBank.bank_name || !newBank.account_number || !newBank.account_holder) {
      alert("Mohon isi semua kolom rekening utama.");
      return;
    }
    setBankAccounts(prev => [...prev, newBank]);
    setNewBank({ bank_name: "", account_number: "", account_holder: "", notes: "" });
  };

  const handleDeleteBank = (index) => {
    setBankAccounts(prev => prev.filter((_, i) => i !== index));
  };

  if (loading) {
    return <div className="loading-container"><div className="spinner"></div></div>;
  }

  const isFree = invitationData?.template_is_premium === 0;

  // Stepper Header Links
  let steps = [
    { num: 1, label: "Mempelai" },
    { num: 2, label: "Acara" },
    { num: 3, label: "Cerita" },
    { num: 4, label: "Galeri" },
    { num: 5, label: "Detail" },
    { num: 6, label: "Aktivasi" }
  ];

  if (isAqiqah) {
    steps = [
      { num: 1, label: "Data Bayi" },
      { num: 2, label: "Jadwal Acara" },
      { num: 4, label: "Galeri Foto" },
      { num: 5, label: "Amplop & Detail" },
      { num: 6, label: "Aktivasi" }
    ];
  } else if (isKhitan) {
    steps = [
      { num: 1, label: "Data Anak" },
      { num: 2, label: "Jadwal Acara" },
      { num: 4, label: "Galeri Foto" },
      { num: 5, label: "Amplop & Detail" },
      { num: 6, label: "Aktivasi" }
    ];
  } else if (isFree) {
    steps = [
      { num: 1, label: "Mempelai" },
      { num: 2, label: "Acara" },
      { num: 5, label: "Selesai" } // Reusing step 5 for basic details
    ];
  }

  return (
    <div className="event-schedule-page page-enter">
      {/* ── STEPPER CONTROLLER ── */}
      <div className="es-progress-wrap" style={{ borderBottom: "1px solid var(--border)", marginBottom: "1.5rem" }}>
        <div className="es-progress" style={{ maxWidth: "800px" }}>
          {steps.map((s, idx) => {
            const isUnlocked = s.num <= maxUnlockedStep;
            return (
              <React.Fragment key={s.num}>
                <div
                  className={`es-step ${activeStep === s.num ? "active" : activeStep > s.num ? "done" : ""}`}
                  onClick={() => {
                    if (isUnlocked) {
                      setActiveStep(s.num);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    } else {
                      showToast(`Silakan lengkapi langkah sebelumnya terlebih dahulu.`);
                    }
                  }}
                  style={{
                    cursor: isUnlocked ? "pointer" : "not-allowed",
                    opacity: isUnlocked ? 1 : 0.5
                  }}
                >
                  <div className="es-step-circle">{activeStep > s.num ? "✓" : s.num}</div>
                  <span>{s.label}</span>
                </div>
                {idx < steps.length - 1 && (
                  <div className={`es-step-line ${activeStep > s.num ? "done" : ""}`} />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* ── CENTERED WIZARD CONTAINER ── */}
      <div className="es-content" style={{ paddingTop: "1rem" }}>
        <div className="es-card" style={{ maxWidth: "760px" }}>

          {/* Top-Level Preview Button (New Tab) */}
          <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "1.5rem", borderBottom: "1px solid var(--border)", paddingBottom: "1rem" }}>
            <button
              onClick={() => window.open(`/template/${invitationData?.template_slug || 'amore'}/${slug}`, '_blank')}
              className="btn-outline"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                borderColor: "var(--brand)",
                color: "var(--brand)",
                fontWeight: 700,
                fontSize: "13px",
                padding: "8px 18px",
                borderRadius: "20px",
                background: "rgba(181, 101, 42, 0.04)",
                transition: "all 0.2s ease"
              }}
              onMouseOver={(e) => {
                e.currentTarget.style.background = "var(--brand)";
                e.currentTarget.style.color = "#fff";
                e.currentTarget.style.transform = "translateY(-1px)";
                e.currentTarget.style.boxShadow = "0 4px 12px rgba(181, 101, 42, 0.2)";
              }}
              onMouseOut={(e) => {
                e.currentTarget.style.background = "rgba(181, 101, 42, 0.04)";
                e.currentTarget.style.color = "var(--brand)";
                e.currentTarget.style.transform = "translateY(0)";
                e.currentTarget.style.boxShadow = "none";
              }}
            >
              <i className="ti ti-search" style={{ fontSize: "16px" }}></i>
              Lihat Pratinjau Undangan
            </button>
          </div>

          {/* STEP 1: BRIDE & GROOM / AQIQAH / KHITAN DATA */}
          {activeStep === 1 && (
            <form onSubmit={handleSaveStep1} className="form-section">
              <h2 className="es-title" style={{ fontSize: "1.5rem", marginBottom: "1rem" }}>
                {isAqiqah ? "👶 Informasi Buah Hati & Orang Tua" : isKhitan ? "👦 Informasi Anak & Orang Tua" : "Groom (Mempelai Pria)"}
              </h2>

              <div className="form-group">
                <label className="es-label">{isAqiqah ? "Nama Lengkap Bayi" : isKhitan ? "Nama Lengkap Anak" : "Nama Lengkap"}</label>
                <input type="text" className="es-input" placeholder={isAqiqah ? "cth. Muhammad Rayyan Al-Farisi" : isKhitan ? "cth. Muhammad Haneen Al-Faris" : "Nama lengkap pria"} value={groom.full_name} onChange={(e) => setGroom(prev => ({ ...prev, full_name: capitalizeName(e.target.value) }))} required />
              </div>
              <div className="form-group">
                <label className="es-label">{isAqiqah ? "Nama Panggilan Bayi" : isKhitan ? "Nama Panggilan Anak" : "Nama Panggilan"}</label>
                <input type="text" className="es-input" placeholder={isAqiqah ? "cth. Rayyan" : isKhitan ? "cth. Haneen" : "Nama panggilan pria"} value={groom.nickname} onChange={(e) => setGroom(prev => ({ ...prev, nickname: capitalizeName(e.target.value) }))} required />
              </div>
              <div className="form-group">
                <label className="es-label">Nama Ayah</label>
                <input type="text" className="es-input" placeholder={isAqiqah || isKhitan ? "Nama lengkap ayah" : "Nama ayah pria"} value={groom.father_name} onChange={(e) => setGroom(prev => ({ ...prev, father_name: capitalizeName(e.target.value) }))} />
              </div>
              <div className="form-group">
                <label className="es-label">Nama Ibu</label>
                <input type="text" className="es-input" placeholder={isAqiqah || isKhitan ? "Nama lengkap ibu" : "Nama ibu pria"} value={groom.mother_name} onChange={(e) => setGroom(prev => ({ ...prev, mother_name: capitalizeName(e.target.value) }))} />
              </div>
              {!(isAqiqah || isKhitan) && (
                <div className="form-group">
                  <label className="es-label">Instagram Username</label>
                  <input type="text" className="es-input" placeholder="Username tanpa @" value={groom.instagram_username} onChange={(e) => setGroom(prev => ({ ...prev, instagram_username: e.target.value }))} />
                </div>
              )}
              <div className="form-group">
                <label className="es-label">{isAqiqah || isKhitan ? "Foto Buah Hati (Opsional)" : "Foto Mempelai Pria"}</label>
                {!(isAqiqah || isKhitan) && (
                  <div style={{ display: "flex", gap: "12px", marginBottom: "12px" }}>
                    <button
                      type="button"
                      onClick={() => {
                        if (isFree) {
                          showToast("Fitur unggah foto sendiri hanya tersedia di template Premium.");
                        } else {
                          setGroomPhotoType("upload");
                        }
                      }}
                      style={{
                        flex: 1,
                        padding: "10px 14px",
                        borderRadius: "10px",
                        border: "1px solid " + (groomPhotoType === "upload" ? "var(--brand)" : "var(--border)"),
                        background: groomPhotoType === "upload" ? "var(--brand)" : "rgba(255,255,255,0.02)",
                        color: groomPhotoType === "upload" ? "#fff" : "var(--text)",
                        fontSize: "13px",
                        fontWeight: 600,
                        cursor: isFree ? "not-allowed" : "pointer",
                        opacity: isFree ? 0.6 : 1,
                        transition: "all 0.2s ease",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "6px"
                      }}
                    >
                      {isFree ? (
                        <i className="ti ti-lock" style={{ fontSize: "14px" }}></i>
                      ) : (
                        <i className="ti ti-upload" style={{ fontSize: "14px" }}></i>
                      )}
                      Unggah Foto Sendiri
                    </button>
                    <button
                      type="button"
                      onClick={() => setGroomPhotoType("avatar")}
                      style={{
                        flex: 1,
                        padding: "10px 14px",
                        borderRadius: "10px",
                        border: "1px solid " + (groomPhotoType === "avatar" ? "var(--brand)" : "var(--border)"),
                        background: groomPhotoType === "avatar" ? "var(--brand)" : "rgba(255,255,255,0.02)",
                        color: groomPhotoType === "avatar" ? "#fff" : "var(--text)",
                        fontSize: "13px",
                        fontWeight: 600,
                        cursor: "pointer",
                        transition: "all 0.2s ease",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "6px"
                      }}
                    >
                      <i className="ti ti-user" style={{ fontSize: "14px" }}></i>
                      Pilih Avatar
                    </button>
                  </div>
                )}

                {(groomPhotoType === "upload" || isAqiqah || isKhitan) ? (
                  <div>
                    <input
                      ref={groomPhotoInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/*"
                      onChange={handleGroomPhotoSelected}
                      style={{ display: "none" }}
                    />

                    {groomPhotoUpload ? (
                      <div
                        style={{
                          position: "relative",
                          width: "160px",
                          height: "160px",
                          borderRadius: "14px",
                          overflow: "hidden",
                          border: groomPhotoUpload.status === "error" ? "1.5px solid #ef4444" : "1px solid rgba(181,101,42,0.4)",
                          background: "#0f172a"
                        }}
                      >
                        <img
                          src={groomPhotoUpload.previewUrl}
                          alt="Preview Foto"
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                            display: "block",
                            filter: groomPhotoUpload.status === "done" ? "brightness(0.85)" : "brightness(0.55)"
                          }}
                        />
                        <div
                          style={{
                            position: "absolute",
                            inset: 0,
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            justifyContent: "center",
                            padding: "10px",
                            color: "#fff",
                            textAlign: "center",
                            gap: "6px"
                          }}
                        >
                          {groomPhotoUpload.status === "error" ? (
                            <>
                              <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#fecaca" }}>⚠️ Gagal</span>
                              <span style={{ fontSize: "0.68rem", color: "#fee2e2", lineHeight: 1.3 }}>{groomPhotoUpload.error}</span>
                            </>
                          ) : groomPhotoUpload.status === "done" ? (
                            <span style={{ fontSize: "0.82rem", fontWeight: 700, color: "#86efac" }}>✓ 100%</span>
                          ) : (
                            <>
                              <span style={{ fontSize: "0.78rem", fontWeight: 700, textShadow: "0 1px 3px rgba(0,0,0,0.6)" }}>
                                {groomPhotoUpload.status === "compressing" ? "Mengompres..." : `${groomPhotoUpload.progress}%`}
                              </span>
                              <div style={{ width: "85%", height: "6px", borderRadius: "999px", background: "rgba(255,255,255,0.28)", overflow: "hidden" }}>
                                <div
                                  style={{
                                    width: `${groomPhotoUpload.status === "compressing" ? 12 : groomPhotoUpload.progress}%`,
                                    height: "100%",
                                    background: "#f59e0b",
                                    borderRadius: "999px",
                                    transition: "width 0.15s ease-out"
                                  }}
                                />
                              </div>
                            </>
                          )}
                        </div>
                        {groomPhotoUpload.status === "error" && (
                          <button
                            type="button"
                            title="Tutup"
                            aria-label="Hapus foto gagal"
                            onClick={handleRemoveGroomPhoto}
                            style={{
                              position: "absolute",
                              top: "6px",
                              right: "6px",
                              width: "24px",
                              height: "24px",
                              borderRadius: "50%",
                              border: "none",
                              background: "#dc2626",
                              color: "#fff",
                              fontSize: "14px",
                              lineHeight: 1,
                              fontWeight: 700,
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center"
                            }}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ) : groomPreview ? (
                      <div style={{ display: "flex", alignItems: "flex-end", gap: "12px", flexWrap: "wrap" }}>
                        <div
                          style={{
                            position: "relative",
                            width: "140px",
                            height: "140px",
                            borderRadius: "14px",
                            overflow: "hidden",
                            border: "1px solid var(--border)",
                            background: "#f8fafc"
                          }}
                        >
                          <img
                            src={groomPreview}
                            alt={isAqiqah || isKhitan ? "Foto Buah Hati" : "Foto Mempelai Pria"}
                            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                          />
                          <span
                            style={{
                              position: "absolute",
                              left: "6px",
                              bottom: "6px",
                              fontSize: "10.5px",
                              fontWeight: 700,
                              padding: "2px 7px",
                              borderRadius: "999px",
                              background: "rgba(22, 163, 74, 0.9)",
                              color: "#fff"
                            }}
                          >
                            ✓ Terunggah
                          </span>
                          <button
                            type="button"
                            title="Hapus foto"
                            aria-label="Hapus foto"
                            onClick={handleRemoveGroomPhoto}
                            style={{
                              position: "absolute",
                              top: "6px",
                              right: "6px",
                              width: "26px",
                              height: "26px",
                              borderRadius: "50%",
                              border: "none",
                              background: "rgba(15, 23, 42, 0.78)",
                              color: "#fff",
                              fontSize: "15px",
                              lineHeight: 1,
                              fontWeight: 700,
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
                              transition: "background 0.15s"
                            }}
                            onMouseEnter={(e) => { e.currentTarget.style.background = "#dc2626"; }}
                            onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(15, 23, 42, 0.78)"; }}
                          >
                            ×
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => groomPhotoInputRef.current?.click()}
                          className="es-btn-back"
                          style={{ padding: "7px 12px", fontSize: "12.5px" }}
                        >
                          Ganti Foto
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => groomPhotoInputRef.current?.click()}
                        style={{
                          width: "100%",
                          padding: "16px",
                          borderRadius: "10px",
                          border: "1.5px dashed rgba(181,101,42,0.4)",
                          background: "var(--surface)",
                          cursor: "pointer",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          gap: "4px",
                          color: "var(--dark)"
                        }}
                      >
                        <span style={{ fontSize: "1.35rem" }}>📤</span>
                        <span style={{ fontSize: "0.85rem", fontWeight: 700 }}>
                          {isAqiqah || isKhitan ? "Pilih Foto Buah Hati (Langsung Upload Otomatis)" : "Pilih Foto Mempelai Pria (Langsung Upload Otomatis)"}
                        </span>
                        <span style={{ fontSize: "0.74rem", color: "var(--muted)" }}>Format JPG, PNG, WEBP</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(70px, 1fr))", gap: "10px", background: "rgba(0,0,0,0.2)", padding: "12px", borderRadius: "var(--radius-md)", border: "1px solid var(--border)" }}>
                      {defaultAvatars.filter(av => av.gender === "groom").map(av => (
                        <div
                          key={av.id}
                          onClick={() => {
                            setGroomFile(null);
                            setGroom(prev => ({ ...prev, photo_url: av.photo_url }));
                            setGroomPreview(`${av.photo_url}`);
                          }}
                          style={{
                            cursor: "pointer",
                            textAlign: "center",
                            padding: "6px",
                            borderRadius: "var(--radius-sm)",
                            border: groom.photo_url === av.photo_url ? "2px solid var(--brand)" : "2px solid transparent",
                            background: groom.photo_url === av.photo_url ? "rgba(181,101,42,0.15)" : "transparent",
                            transition: "all 0.2s"
                          }}
                        >
                          <img
                            src={`${av.photo_url}`}
                            alt={av.name}
                            style={{ width: "48px", height: "48px", objectFit: "cover", borderRadius: "50%" }}
                          />
                        </div>
                      ))}
                    </div>
                    {groomPreview && (
                      <div style={{ marginTop: "10px", display: "flex", alignItems: "center", gap: "12px" }}>
                        <img src={groomPreview} alt="Preview" style={{ width: "80px", height: "80px", objectFit: "cover", borderRadius: "50%" }} />
                        <span style={{ fontSize: "12px", color: "var(--text-light)" }}>Pratinjau Avatar Mempelai Pria</span>
                      </div>
                    )}
                  </>
                )}
              </div>

              {!(isAqiqah || isKhitan) && (
                <>
                  <div className="es-divider" />

                  <h2 className="es-title" style={{ fontSize: "1.5rem", marginBottom: "1rem" }}>Bride (Mempelai Wanita)</h2>
                  <div className="form-group">
                    <label className="es-label">Nama Lengkap</label>
                    <input type="text" className="es-input" placeholder="Nama lengkap wanita" value={bride.full_name} onChange={(e) => setBride(prev => ({ ...prev, full_name: capitalizeName(e.target.value) }))} required={!(isAqiqah || isKhitan)} />
                  </div>
                  <div className="form-group">
                    <label className="es-label">Nama Panggilan</label>
                    <input type="text" className="es-input" placeholder="Nama panggilan wanita" value={bride.nickname} onChange={(e) => setBride(prev => ({ ...prev, nickname: capitalizeName(e.target.value) }))} required={!(isAqiqah || isKhitan)} />
                  </div>
                  <div className="form-group">
                    <label className="es-label">Nama Ayah</label>
                    <input type="text" className="es-input" placeholder="Nama ayah wanita" value={bride.father_name} onChange={(e) => setBride(prev => ({ ...prev, father_name: capitalizeName(e.target.value) }))} />
                  </div>
                  <div className="form-group">
                    <label className="es-label">Nama Ibu</label>
                    <input type="text" className="es-input" placeholder="Nama ibu wanita" value={bride.mother_name} onChange={(e) => setBride(prev => ({ ...prev, mother_name: capitalizeName(e.target.value) }))} />
                  </div>
                  <div className="form-group">
                    <label className="es-label">Instagram Username</label>
                    <input type="text" className="es-input" placeholder="Username tanpa @" value={bride.instagram_username} onChange={(e) => setBride(prev => ({ ...prev, instagram_username: e.target.value }))} />
                  </div>
                  <div className="form-group">
                    <label className="es-label">Foto Mempelai Wanita</label>
                    <div style={{ display: "flex", gap: "12px", marginBottom: "12px" }}>
                      <button
                        type="button"
                        onClick={() => {
                          if (isFree) {
                            showToast("Fitur unggah foto sendiri hanya tersedia di template Premium.");
                          } else {
                            setBridePhotoType("upload");
                          }
                        }}
                        style={{
                          flex: 1,
                          padding: "10px 14px",
                          borderRadius: "10px",
                          border: "1px solid " + (bridePhotoType === "upload" ? "var(--brand)" : "var(--border)"),
                          background: bridePhotoType === "upload" ? "var(--brand)" : "rgba(255,255,255,0.02)",
                          color: bridePhotoType === "upload" ? "#fff" : "var(--text)",
                          fontSize: "13px",
                          fontWeight: 600,
                          cursor: isFree ? "not-allowed" : "pointer",
                          opacity: isFree ? 0.6 : 1,
                          transition: "all 0.2s ease",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: "6px"
                        }}
                      >
                        {isFree ? (
                          <i className="ti ti-lock" style={{ fontSize: "14px" }}></i>
                        ) : (
                          <i className="ti ti-upload" style={{ fontSize: "14px" }}></i>
                        )}
                        Unggah Foto Sendiri
                      </button>
                      <button
                        type="button"
                        onClick={() => setBridePhotoType("avatar")}
                        style={{
                          flex: 1,
                          padding: "10px 14px",
                          borderRadius: "10px",
                          border: "1px solid " + (bridePhotoType === "avatar" ? "var(--brand)" : "var(--border)"),
                          background: bridePhotoType === "avatar" ? "var(--brand)" : "rgba(255,255,255,0.02)",
                          color: bridePhotoType === "avatar" ? "#fff" : "var(--text)",
                          fontSize: "13px",
                          fontWeight: 600,
                          cursor: "pointer",
                          transition: "all 0.2s ease",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: "6px"
                        }}
                      >
                        <i className="ti ti-user" style={{ fontSize: "14px" }}></i>
                        Pilih Avatar
                      </button>
                    </div>

                    {bridePhotoType === "upload" ? (
                      <div>
                        <input
                          ref={bridePhotoInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/*"
                          onChange={handleBridePhotoSelected}
                          style={{ display: "none" }}
                        />

                        {bridePhotoUpload ? (
                          <div
                            style={{
                              position: "relative",
                              width: "160px",
                              height: "160px",
                              borderRadius: "14px",
                              overflow: "hidden",
                              border: bridePhotoUpload.status === "error" ? "1.5px solid #ef4444" : "1px solid rgba(181,101,42,0.4)",
                              background: "#0f172a"
                            }}
                          >
                            <img
                              src={bridePhotoUpload.previewUrl}
                              alt="Preview Foto Mempelai Wanita"
                              style={{
                                width: "100%",
                                height: "100%",
                                objectFit: "cover",
                                display: "block",
                                filter: bridePhotoUpload.status === "done" ? "brightness(0.85)" : "brightness(0.55)"
                              }}
                            />
                            <div
                              style={{
                                position: "absolute",
                                inset: 0,
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "center",
                                justifyContent: "center",
                                padding: "10px",
                                color: "#fff",
                                textAlign: "center",
                                gap: "6px"
                              }}
                            >
                              {bridePhotoUpload.status === "error" ? (
                                <>
                                  <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#fecaca" }}>⚠️ Gagal</span>
                                  <span style={{ fontSize: "0.68rem", color: "#fee2e2", lineHeight: 1.3 }}>{bridePhotoUpload.error}</span>
                                </>
                              ) : bridePhotoUpload.status === "done" ? (
                                <span style={{ fontSize: "0.82rem", fontWeight: 700, color: "#86efac" }}>✓ 100%</span>
                              ) : (
                                <>
                                  <span style={{ fontSize: "0.78rem", fontWeight: 700, textShadow: "0 1px 3px rgba(0,0,0,0.6)" }}>
                                    {bridePhotoUpload.status === "compressing" ? "Mengompres..." : `${bridePhotoUpload.progress}%`}
                                  </span>
                                  <div style={{ width: "85%", height: "6px", borderRadius: "999px", background: "rgba(255,255,255,0.28)", overflow: "hidden" }}>
                                    <div
                                      style={{
                                        width: `${bridePhotoUpload.status === "compressing" ? 12 : bridePhotoUpload.progress}%`,
                                        height: "100%",
                                        background: "#f59e0b",
                                        borderRadius: "999px",
                                        transition: "width 0.15s ease-out"
                                      }}
                                    />
                                  </div>
                                </>
                              )}
                            </div>
                            {bridePhotoUpload.status === "error" && (
                              <button
                                type="button"
                                title="Tutup"
                                aria-label="Hapus foto gagal"
                                onClick={handleRemoveBridePhoto}
                                style={{
                                  position: "absolute",
                                  top: "6px",
                                  right: "6px",
                                  width: "24px",
                                  height: "24px",
                                  borderRadius: "50%",
                                  border: "none",
                                  background: "#dc2626",
                                  color: "#fff",
                                  fontSize: "14px",
                                  lineHeight: 1,
                                  fontWeight: 700,
                                  cursor: "pointer",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center"
                                }}
                              >
                                ×
                              </button>
                            )}
                          </div>
                        ) : bridePreview ? (
                          <div style={{ display: "flex", alignItems: "flex-end", gap: "12px", flexWrap: "wrap" }}>
                            <div
                              style={{
                                position: "relative",
                                width: "140px",
                                height: "140px",
                                borderRadius: "14px",
                                overflow: "hidden",
                                border: "1px solid var(--border)",
                                background: "#f8fafc"
                              }}
                            >
                              <img
                                src={bridePreview}
                                alt="Foto Mempelai Wanita"
                                style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                              />
                              <span
                                style={{
                                  position: "absolute",
                                  left: "6px",
                                  bottom: "6px",
                                  fontSize: "10.5px",
                                  fontWeight: 700,
                                  padding: "2px 7px",
                                  borderRadius: "999px",
                                  background: "rgba(22, 163, 74, 0.9)",
                                  color: "#fff"
                                }}
                              >
                                ✓ Terunggah
                              </span>
                              <button
                                type="button"
                                title="Hapus foto"
                                aria-label="Hapus foto mempelai wanita"
                                onClick={handleRemoveBridePhoto}
                                style={{
                                  position: "absolute",
                                  top: "6px",
                                  right: "6px",
                                  width: "26px",
                                  height: "26px",
                                  borderRadius: "50%",
                                  border: "none",
                                  background: "rgba(15, 23, 42, 0.78)",
                                  color: "#fff",
                                  fontSize: "15px",
                                  lineHeight: 1,
                                  fontWeight: 700,
                                  cursor: "pointer",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
                                  transition: "background 0.15s"
                                }}
                                onMouseEnter={(e) => { e.currentTarget.style.background = "#dc2626"; }}
                                onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(15, 23, 42, 0.78)"; }}
                              >
                                ×
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => bridePhotoInputRef.current?.click()}
                              className="es-btn-back"
                              style={{ padding: "7px 12px", fontSize: "12.5px" }}
                            >
                              Ganti Foto
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => bridePhotoInputRef.current?.click()}
                            style={{
                              width: "100%",
                              padding: "16px",
                              borderRadius: "10px",
                              border: "1.5px dashed rgba(181,101,42,0.4)",
                              background: "var(--surface)",
                              cursor: "pointer",
                              display: "flex",
                              flexDirection: "column",
                              alignItems: "center",
                              gap: "4px",
                              color: "var(--dark)"
                            }}
                          >
                            <span style={{ fontSize: "1.35rem" }}>📤</span>
                            <span style={{ fontSize: "0.85rem", fontWeight: 700 }}>Pilih Foto Mempelai Wanita (Langsung Upload Otomatis)</span>
                            <span style={{ fontSize: "0.74rem", color: "var(--muted)" }}>Format JPG, PNG, WEBP</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(70px, 1fr))", gap: "10px", background: "rgba(0,0,0,0.2)", padding: "12px", borderRadius: "var(--radius-md)", border: "1px solid var(--border)" }}>
                          {defaultAvatars.filter(av => av.gender === "bride").map(av => (
                            <div
                              key={av.id}
                              onClick={() => {
                                setBrideFile(null);
                                setBride(prev => ({ ...prev, photo_url: av.photo_url }));
                                setBridePreview(`${av.photo_url}`);
                              }}
                              style={{
                                cursor: "pointer",
                                textAlign: "center",
                                padding: "6px",
                                borderRadius: "var(--radius-sm)",
                                border: bride.photo_url === av.photo_url ? "2px solid var(--brand)" : "2px solid transparent",
                                background: bride.photo_url === av.photo_url ? "rgba(181,101,42,0.15)" : "transparent",
                                transition: "all 0.2s"
                              }}
                            >
                              <img
                                src={`${av.photo_url}`}
                                alt={av.name}
                                style={{ width: "48px", height: "48px", objectFit: "cover", borderRadius: "50%" }}
                              />
                            </div>
                          ))}
                        </div>
                        {bridePreview && (
                          <div style={{ marginTop: "10px", display: "flex", alignItems: "center", gap: "12px" }}>
                            <img src={bridePreview} alt="Preview" style={{ width: "80px", height: "80px", objectFit: "cover", borderRadius: "50%" }} />
                            <span style={{ fontSize: "12px", color: "var(--text-light)" }}>Pratinjau Avatar Mempelai Wanita</span>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </>
              )}

              <div className="es-actions">
                <button type="button" className="es-btn-back" onClick={() => navigate("/")}>Batal</button>
                <button
                  type="submit"
                  className="es-btn-next"
                  disabled={
                    saving ||
                    Boolean(groomPhotoUpload && (groomPhotoUpload.status === "compressing" || groomPhotoUpload.status === "uploading")) ||
                    Boolean(bridePhotoUpload && (bridePhotoUpload.status === "compressing" || bridePhotoUpload.status === "uploading"))
                  }
                >
                  {(groomPhotoUpload && (groomPhotoUpload.status === "compressing" || groomPhotoUpload.status === "uploading")) ||
                  (bridePhotoUpload && (bridePhotoUpload.status === "compressing" || bridePhotoUpload.status === "uploading"))
                    ? "Mengunggah foto..."
                    : saving
                      ? "Menyimpan..."
                      : "Simpan & Lanjutkan →"}
                </button>
              </div>
            </form>
          )}

          {/* STEP 2: EVENT DETAILS */}
          {activeStep === 2 && (
            <form onSubmit={handleSaveStep2} className="form-section">
              <h2 className="es-title" style={{ fontSize: "1.5rem", marginBottom: "1rem" }}>
                {isAqiqah ? "👶 Acara Tasyakuran & Aqiqah" : isKhitan ? "👦 Acara Tasyakuran Khitanan" : "🕌 Acara Akad Nikah"}
              </h2>
              <div className="form-group">
                <label className="es-label">{isAqiqah ? "Tanggal Acara Aqiqah" : isKhitan ? "Tanggal Acara Khitanan" : "Tanggal Akad"}</label>
                <input type="date" className="es-input" value={akad.event_date} onChange={(e) => setAddDate(e, setAkad)} required />
              </div>
              <div className="es-time-row">
                <div className="form-group">
                  <label className="es-label">{isAqiqah ? "Jam Mulai Aqiqah" : isKhitan ? "Jam Mulai Khitanan" : "Jam Mulai Akad"}</label>
                  <input type="time" className="es-input" value={akad.start_time} onChange={(e) => setAkad(prev => ({ ...prev, start_time: e.target.value }))} required />
                </div>
                <div className="form-group">
                  <label className="es-label">{isAqiqah ? "Jam Berakhir Aqiqah" : isKhitan ? "Jam Berakhir Khitanan" : "Jam Berakhir Akad"}</label>
                  <input type="time" className="es-input" value={akad.end_time} onChange={(e) => setAkad(prev => ({ ...prev, end_time: e.target.value }))} />
                  <span className="es-field-hint">Kosongkan jika s/d selesai</span>
                </div>
              </div>
              <div className="form-group">
                <label className="es-label">{isAqiqah ? "Alamat & Lokasi Acara Aqiqah" : isKhitan ? "Alamat & Lokasi Acara Khitanan" : "Tempat Akad / Alamat"}</label>
                <textarea className="es-input" placeholder={isAqiqah ? "Alamat lengkap kediaman / lokasi tasyakuran" : isKhitan ? "Alamat lengkap kediaman / lokasi syukuran khitanan" : "Nama Gedung / Rumah & Alamat lengkap"} value={akad.event_address} onChange={(e) => setAkad(prev => ({ ...prev, event_address: e.target.value }))} required />
              </div>
              <div className="form-group">
                <label className="es-label">Google Maps Link</label>
                <input type="url" className="es-input" placeholder="https://maps.google.com/..." value={akad.google_map_link} onChange={(e) => setAkad(prev => ({ ...prev, google_map_link: e.target.value }))} />
              </div>

              {!isAqiqah && !isKhitan && (
                <>
                  <div className="es-divider" />

                  <div className="es-resepsi-header">
                    <h2 className="es-title" style={{ fontSize: "1.5rem" }}>🥂 Acara Resepsi</h2>
                    <label className="es-toggle-label" style={{ cursor: "pointer" }}>
                      <input type="checkbox" className="es-toggle-input" checked={hasResepsi} onChange={(e) => setHasResepsi(e.target.checked)} />
                      <span className="es-toggle-track"><span className="es-toggle-thumb" /></span>
                      <span className="es-toggle-text">{hasResepsi ? "Ada resepsi" : "Tanpa resepsi"}</span>
                    </label>
                  </div>

                  {hasResepsi && (
                    <div className="es-resepsi-fields page-enter" style={{ marginTop: "1rem" }}>
                      <div className="form-group">
                        <label className="es-label">Tanggal Resepsi</label>
                        <input type="date" className="es-input" value={resepsi.event_date} onChange={(e) => setAddDate(e, setResepsi)} required />
                      </div>
                      <div className="es-time-row">
                        <div className="form-group">
                          <label className="es-label">Jam Mulai Resepsi</label>
                          <input type="time" className="es-input" value={resepsi.start_time} onChange={(e) => setResepsi(prev => ({ ...prev, start_time: e.target.value }))} required />
                        </div>
                        <div className="form-group">
                          <label className="es-label">Jam Berakhir Resepsi</label>
                          <input type="time" className="es-input" value={resepsi.end_time} onChange={(e) => setResepsi(prev => ({ ...prev, end_time: e.target.value }))} />
                          <span className="es-field-hint">Kosongkan jika s/d selesai</span>
                        </div>
                      </div>
                      <div className="form-group">
                        <label className="es-label">Tempat Resepsi / Alamat</label>
                        <textarea className="es-input" placeholder="Nama Gedung / Alamat lengkap" value={resepsi.event_address} onChange={(e) => setResepsi(prev => ({ ...prev, event_address: e.target.value }))} required />
                      </div>
                      <div className="form-group">
                        <label className="es-label">Google Maps Link</label>
                        <input type="url" className="es-input" placeholder="https://maps.google.com/..." value={resepsi.google_map_link} onChange={(e) => setResepsi(prev => ({ ...prev, google_map_link: e.target.value }))} />
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="es-actions">
                <button type="button" className="es-btn-back" onClick={() => setActiveStep(1)}>← Kembali</button>
                <button type="submit" className="es-btn-next" disabled={saving}>
                  {saving ? "Menyimpan..." : "Simpan & Lanjutkan →"}
                </button>
              </div>
            </form>
          )}

          {/* STEP 3: LOVE STORY */}
          {activeStep === 3 && (() => {
            const isStoryPhotoUploading = Boolean(
              storyUpload && (storyUpload.status === "compressing" || storyUpload.status === "uploading")
            );

            return (
              <div className="form-section">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1.5rem", flexWrap: "wrap", gap: "10px" }}>
                  <h2 className="es-title" style={{ fontSize: "1.5rem", margin: 0 }}>💞 Perjalanan Cinta (Opsional)</h2>
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => setShowExampleModal(true)}
                    style={{
                      fontSize: "12px",
                      padding: "6px 14px",
                      borderRadius: "20px",
                      borderColor: "var(--brand)",
                      color: "var(--brand)",
                      fontWeight: 700,
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      background: "rgba(181, 101, 42, 0.02)",
                      transition: "all 0.2s"
                    }}
                    onMouseOver={(e) => {
                      e.currentTarget.style.background = "var(--brand)";
                      e.currentTarget.style.color = "#fff";
                    }}
                    onMouseOut={(e) => {
                      e.currentTarget.style.background = "rgba(181, 101, 42, 0.02)";
                      e.currentTarget.style.color = "var(--brand)";
                    }}
                  >
                    <i className="ti ti-info-circle" style={{ fontSize: "14px" }}></i>
                    Lihat Contoh
                  </button>
                </div>

                {/* Existing Stories List */}
                {stories.length > 0 && (
                  <div className="stories-list" style={{ marginBottom: "1.5rem", display: "flex", flexDirection: "column", gap: "10px" }}>
                    {stories.map(s => {
                      const isEditingThis = editingStoryId === s.id;
                      return (
                        <div
                          key={s.id}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: "12px",
                            padding: "12px",
                            border: isEditingThis ? "1.5px solid var(--brand)" : "1px solid var(--border)",
                            background: isEditingThis ? "rgba(181, 101, 42, 0.05)" : "transparent",
                            borderRadius: "var(--radius-sm)",
                            transition: "all 0.15s"
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0, flex: 1 }}>
                            {s.photo_url && (
                              <img
                                src={`${s.photo_url}`}
                                alt={s.title}
                                style={{ width: "54px", height: "54px", objectFit: "cover", borderRadius: "8px", flexShrink: 0, border: "1px solid var(--border)" }}
                              />
                            )}
                            <div style={{ minWidth: 0 }}>
                              <strong style={{ fontSize: "14px", display: "block", color: "var(--dark)" }}>
                                {s.title}
                                {isEditingThis && (
                                  <span style={{ marginLeft: "6px", fontSize: "11px", fontWeight: 700, color: "var(--brand)" }}>
                                    (Sedang diedit)
                                  </span>
                                )}
                              </strong>
                              {s.story_date && (
                                <span style={{ fontSize: "12px", color: "var(--muted)", display: "block" }}>{s.story_date}</span>
                              )}
                              {s.description && (
                                <span style={{ fontSize: "12px", color: "var(--text)", display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginTop: "2px" }}>
                                  {s.description}
                                </span>
                              )}
                            </div>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexShrink: 0 }}>
                            <button
                              type="button"
                              className="auth-link"
                              style={{ color: "var(--brand)", fontWeight: 700, background: "none", border: "none", cursor: "pointer", padding: "4px 6px" }}
                              onClick={() => handleStartEditStory(s)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="auth-link"
                              style={{ color: "#dc2626", fontWeight: 700, background: "none", border: "none", cursor: "pointer", padding: "4px 6px" }}
                              onClick={() => handleDeleteStory(s.id)}
                            >
                              Hapus
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <form
                  ref={storyFormRef}
                  onSubmit={handleSaveStory}
                  style={{
                    border: editingStoryId ? "1.5px solid var(--brand)" : "1.5px dashed rgba(181,101,42,0.3)",
                    padding: "1.25rem",
                    borderRadius: "var(--radius-md)",
                    marginBottom: "1.5rem",
                    background: editingStoryId ? "rgba(181,101,42,0.03)" : "transparent"
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "10px", gap: "8px" }}>
                    <h3 style={{ fontSize: "14px", fontWeight: 700, margin: 0 }}>
                      {editingStoryId ? "✏️ Edit Cerita" : "Tambah Cerita Baru"}
                    </h3>
                    {editingStoryId && (
                      <button
                        type="button"
                        onClick={handleCancelEditStory}
                        style={{ background: "none", border: "none", color: "var(--muted)", fontSize: "12.5px", fontWeight: 700, cursor: "pointer" }}
                      >
                        Batal Edit
                      </button>
                    )}
                  </div>

                  <div className="form-group">
                    <label className="es-label">Judul Cerita</label>
                    <input type="text" className="es-input" placeholder="e.g. Pertama Kali Bertemu" value={newStory.title} onChange={(e) => setNewStory(prev => ({ ...prev, title: e.target.value }))} required />
                  </div>
                  <div className="form-group">
                    <label className="es-label">Tanggal / Waktu Kejadian</label>
                    <input type="text" className="es-input" placeholder="e.g. 10 Oktober 2021" value={newStory.story_date} onChange={(e) => setNewStory(prev => ({ ...prev, story_date: e.target.value }))} />
                  </div>
                  <div className="form-group">
                    <label className="es-label">Ceritakan Kisahnya</label>
                    <textarea className="es-input" rows={3} placeholder="Ceritakan bagaimana kisahnya..." value={newStory.description} onChange={(e) => setNewStory(prev => ({ ...prev, description: e.target.value }))} required />
                  </div>

                  <div className="form-group">
                    <label className="es-label">Foto Cerita (Opsional)</label>
                    <input
                      ref={storyPhotoInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/*"
                      onChange={handleStoryPhotoSelected}
                      style={{ display: "none" }}
                    />

                    {storyUpload ? (
                      <div
                        style={{
                          position: "relative",
                          width: "180px",
                          height: "130px",
                          borderRadius: "10px",
                          overflow: "hidden",
                          border: storyUpload.status === "error" ? "1.5px solid #ef4444" : "1px solid rgba(181,101,42,0.4)",
                          background: "#0f172a"
                        }}
                      >
                        <img
                          src={storyUpload.previewUrl}
                          alt="Preview Foto Cerita"
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                            display: "block",
                            filter: storyUpload.status === "done" ? "brightness(0.85)" : "brightness(0.55)"
                          }}
                        />
                        <div
                          style={{
                            position: "absolute",
                            inset: 0,
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            justifyContent: "center",
                            padding: "10px",
                            color: "#fff",
                            textAlign: "center",
                            gap: "6px"
                          }}
                        >
                          {storyUpload.status === "error" ? (
                            <>
                              <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#fecaca" }}>⚠️ Gagal</span>
                              <span style={{ fontSize: "0.68rem", color: "#fee2e2", lineHeight: 1.3 }}>{storyUpload.error}</span>
                            </>
                          ) : storyUpload.status === "done" ? (
                            <span style={{ fontSize: "0.82rem", fontWeight: 700, color: "#86efac" }}>✓ 100%</span>
                          ) : (
                            <>
                              <span style={{ fontSize: "0.76rem", fontWeight: 700, textShadow: "0 1px 3px rgba(0,0,0,0.6)" }}>
                                {storyUpload.status === "compressing" ? "Mengompres..." : `${storyUpload.progress}%`}
                              </span>
                              <div style={{ width: "85%", height: "6px", borderRadius: "999px", background: "rgba(255,255,255,0.28)", overflow: "hidden" }}>
                                <div
                                  style={{
                                    width: `${storyUpload.status === "compressing" ? 12 : storyUpload.progress}%`,
                                    height: "100%",
                                    background: "#f59e0b",
                                    borderRadius: "999px",
                                    transition: "width 0.15s ease-out"
                                  }}
                                />
                              </div>
                            </>
                          )}
                        </div>
                        {storyUpload.status === "error" && (
                          <button
                            type="button"
                            title="Tutup"
                            aria-label="Hapus foto gagal"
                            onClick={handleRemoveStoryPhoto}
                            style={{
                              position: "absolute",
                              top: "6px",
                              right: "6px",
                              width: "24px",
                              height: "24px",
                              borderRadius: "50%",
                              border: "none",
                              background: "#dc2626",
                              color: "#fff",
                              fontSize: "14px",
                              lineHeight: 1,
                              fontWeight: 700,
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center"
                            }}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ) : newStory.photo_url ? (
                      <div style={{ display: "flex", alignItems: "flex-end", gap: "12px", flexWrap: "wrap" }}>
                        <div
                          style={{
                            position: "relative",
                            width: "180px",
                            height: "130px",
                            borderRadius: "10px",
                            overflow: "hidden",
                            border: "1px solid var(--border)",
                            background: "#f8fafc"
                          }}
                        >
                          <img
                            src={`${newStory.photo_url}`}
                            alt="Foto Cerita"
                            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                          />
                          <span
                            style={{
                              position: "absolute",
                              left: "6px",
                              bottom: "6px",
                              fontSize: "10.5px",
                              fontWeight: 700,
                              padding: "2px 7px",
                              borderRadius: "999px",
                              background: "rgba(22, 163, 74, 0.9)",
                              color: "#fff"
                            }}
                          >
                            ✓ Terunggah
                          </span>
                          <button
                            type="button"
                            title="Hapus foto cerita"
                            aria-label="Hapus foto cerita"
                            onClick={handleRemoveStoryPhoto}
                            style={{
                              position: "absolute",
                              top: "6px",
                              right: "6px",
                              width: "26px",
                              height: "26px",
                              borderRadius: "50%",
                              border: "none",
                              background: "rgba(15, 23, 42, 0.78)",
                              color: "#fff",
                              fontSize: "15px",
                              lineHeight: 1,
                              fontWeight: 700,
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
                              transition: "background 0.15s"
                            }}
                            onMouseEnter={(e) => { e.currentTarget.style.background = "#dc2626"; }}
                            onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(15, 23, 42, 0.78)"; }}
                          >
                            ×
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => storyPhotoInputRef.current?.click()}
                          className="es-btn-back"
                          style={{ padding: "7px 12px", fontSize: "12.5px" }}
                        >
                          Ganti Foto
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => storyPhotoInputRef.current?.click()}
                        style={{
                          width: "100%",
                          padding: "14px",
                          borderRadius: "10px",
                          border: "1.5px dashed rgba(181,101,42,0.4)",
                          background: "var(--surface)",
                          cursor: "pointer",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          gap: "4px",
                          color: "var(--dark)"
                        }}
                      >
                        <span style={{ fontSize: "1.25rem" }}>📤</span>
                        <span style={{ fontSize: "0.85rem", fontWeight: 700 }}>Pilih Foto Cerita (Langsung Upload Otomatis)</span>
                        <span style={{ fontSize: "0.74rem", color: "var(--muted)" }}>Format JPG, PNG, WEBP</span>
                      </button>
                    )}
                  </div>

                  <div style={{ display: "flex", gap: "10px" }}>
                    {editingStoryId && (
                      <button
                        type="button"
                        className="es-btn-back"
                        style={{ flex: 1, padding: "10px" }}
                        onClick={handleCancelEditStory}
                        disabled={storyLoading}
                      >
                        Batal
                      </button>
                    )}
                    <button
                      type="submit"
                      className="btn-primary"
                      style={{ flex: 2, width: "100%", padding: "10px" }}
                      disabled={storyLoading || isStoryPhotoUploading}
                    >
                      {isStoryPhotoUploading
                        ? "Mengunggah foto..."
                        : storyLoading
                          ? (editingStoryId ? "Menyimpan..." : "Menambahkan...")
                          : (editingStoryId ? "Simpan Perubahan" : "Tambah Cerita")}
                    </button>
                  </div>
                </form>

                <div className="es-actions">
                  <button type="button" className="es-btn-back" onClick={() => setActiveStep(2)}>← Kembali</button>
                  <button
                    type="button"
                    className="es-btn-next"
                    disabled={isStoryPhotoUploading}
                    onClick={() => { setActiveStep(4); setMaxUnlockedStep(prev => Math.max(prev, 4)); }}
                  >
                    Lanjutkan →
                  </button>
                </div>
              </div>
            );
          })()}

          {/* STEP 4: GALLERY MOMENTS */}
          {activeStep === 4 && (() => {
            const activeUploadsCount = uploadingMoments.filter(u => u.status !== "error").length;
            const totalGalleryCount = moments.length + activeUploadsCount;
            const isGalleryFull = totalGalleryCount >= MAX_GALLERY_PHOTOS;
            const isGalleryUploading = uploadingMoments.some(u => u.status === "compressing" || u.status === "uploading");

            return (
              <div className="form-section">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px", marginBottom: "0.75rem" }}>
                  <h2 className="es-title" style={{ fontSize: "1.5rem", margin: 0 }}>📸 Galeri Foto (Moments)</h2>
                  <span style={{
                    fontSize: "0.8rem",
                    fontWeight: 700,
                    padding: "4px 12px",
                    borderRadius: "999px",
                    background: isGalleryFull ? "rgba(234, 88, 12, 0.12)" : "rgba(181, 101, 42, 0.1)",
                    color: isGalleryFull ? "#c2410c" : "var(--brand, #b5652a)",
                    border: `1px solid ${isGalleryFull ? "rgba(234, 88, 12, 0.28)" : "rgba(181, 101, 42, 0.25)"}`
                  }}>
                    {totalGalleryCount} / {MAX_GALLERY_PHOTOS} Foto
                  </span>
                </div>

                <p style={{ fontSize: "0.84rem", color: "var(--muted)", marginBottom: "1rem" }}>
                  Maksimal {MAX_GALLERY_PHOTOS} foto galeri. Begitu foto dipilih, proses unggah akan langsung berjalan otomatis.
                </p>

                {/* Auto-Upload Picker */}
                <div style={{ marginBottom: "1.5rem" }}>
                  <label
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "6px",
                      padding: "20px 16px",
                      borderRadius: "12px",
                      border: `2px dashed ${isGalleryFull ? "var(--border)" : "rgba(181,101,42,0.45)"}`,
                      background: isGalleryFull ? "rgba(0,0,0,0.03)" : "var(--surface)",
                      cursor: isGalleryFull ? "not-allowed" : "pointer",
                      opacity: isGalleryFull ? 0.65 : 1,
                      textAlign: "center",
                      transition: "all 0.2s"
                    }}
                  >
                    <input
                      ref={galleryInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/*"
                      multiple
                      disabled={isGalleryFull}
                      onChange={handleGalleryFilesSelected}
                      style={{ display: "none" }}
                    />
                    <span style={{ fontSize: "1.6rem" }}>{isGalleryFull ? "✅" : "📤"}</span>
                    <span style={{ fontSize: "0.9rem", fontWeight: 700, color: "var(--dark)" }}>
                      {isGalleryFull
                        ? `Batas maksimal ${MAX_GALLERY_PHOTOS} foto sudah tercapai`
                        : "Klik untuk Pilih Foto Galeri (Bisa pilih sekaligus)"}
                    </span>
                    <span style={{ fontSize: "0.78rem", color: "var(--muted)" }}>
                      {isGalleryFull
                        ? "Klik tombol × pada salah satu foto di bawah jika ingin mengganti."
                        : `Tersisa ${Math.max(0, MAX_GALLERY_PHOTOS - totalGalleryCount)} slot foto • Format JPG, PNG, WEBP`}
                    </span>
                  </label>
                </div>

                {/* Combined Saved + Uploading Moments Grid */}
                {(moments.length > 0 || uploadingMoments.length > 0) && (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: "12px", marginBottom: "1.5rem" }}>
                    {/* Saved Photos */}
                    {moments.map((m, idx) => {
                      const isDeleting = Boolean(m.id && deletingMomentIds[m.id]);
                      return (
                        <div
                          key={m.id || `moment-${idx}`}
                          style={{
                            position: "relative",
                            borderRadius: "10px",
                            overflow: "hidden",
                            border: "1px solid var(--border)",
                            background: "#f8fafc",
                            height: "136px",
                            opacity: isDeleting ? 0.5 : 1,
                            transition: "opacity 0.2s"
                          }}
                        >
                          <img
                            src={`${m.photo_url}`}
                            alt={`Foto Galeri ${idx + 1}`}
                            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                          />
                          <button
                            type="button"
                            title="Hapus foto"
                            aria-label="Hapus foto"
                            disabled={isDeleting}
                            onClick={() => handleDeleteMoment(m)}
                            style={{
                              position: "absolute",
                              top: "6px",
                              right: "6px",
                              width: "26px",
                              height: "26px",
                              borderRadius: "50%",
                              border: "none",
                              background: "rgba(15, 23, 42, 0.75)",
                              color: "#fff",
                              fontSize: "15px",
                              lineHeight: 1,
                              fontWeight: 700,
                              cursor: isDeleting ? "wait" : "pointer",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
                              transition: "background 0.15s"
                            }}
                            onMouseEnter={(e) => { if (!isDeleting) e.currentTarget.style.background = "#dc2626"; }}
                            onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(15, 23, 42, 0.75)"; }}
                          >
                            {isDeleting ? "…" : "×"}
                          </button>
                        </div>
                      );
                    })}

                    {/* Uploading / Error Photos with Per-Image Progress */}
                    {uploadingMoments.map((item) => (
                      <div
                        key={item.tempId}
                        style={{
                          position: "relative",
                          borderRadius: "10px",
                          overflow: "hidden",
                          border: item.status === "error" ? "1.5px solid #ef4444" : "1px solid rgba(181,101,42,0.4)",
                          background: "#0f172a",
                          height: "136px"
                        }}
                      >
                        <img
                          src={item.previewUrl}
                          alt={item.name}
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                            display: "block",
                            filter: item.status === "done" ? "brightness(0.85)" : "brightness(0.55)"
                          }}
                        />

                        {/* Progress Overlay */}
                        <div
                          style={{
                            position: "absolute",
                            inset: 0,
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            justifyContent: "center",
                            padding: "10px",
                            color: "#fff",
                            textAlign: "center",
                            gap: "6px"
                          }}
                        >
                          {item.status === "error" ? (
                            <>
                              <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#fecaca" }}>
                                ⚠️ Gagal
                              </span>
                              <span style={{ fontSize: "0.68rem", color: "#fee2e2", lineHeight: 1.3 }}>
                                {item.error}
                              </span>
                            </>
                          ) : item.status === "done" ? (
                            <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#86efac" }}>
                              ✓ 100%
                            </span>
                          ) : (
                            <>
                              <span style={{ fontSize: "0.76rem", fontWeight: 700, textShadow: "0 1px 3px rgba(0,0,0,0.6)" }}>
                                {item.status === "compressing" ? "Mengompres..." : `${item.progress}%`}
                              </span>
                              <div style={{ width: "85%", height: "6px", borderRadius: "999px", background: "rgba(255,255,255,0.28)", overflow: "hidden" }}>
                                <div
                                  style={{
                                    width: `${item.status === "compressing" ? 12 : item.progress}%`,
                                    height: "100%",
                                    background: "#f59e0b",
                                    borderRadius: "999px",
                                    transition: "width 0.15s ease-out"
                                  }}
                                />
                              </div>
                            </>
                          )}
                        </div>

                        {item.status === "error" && (
                          <button
                            type="button"
                            title="Tutup"
                            aria-label="Tutup foto gagal"
                            onClick={() => handleDismissFailedUpload(item.tempId)}
                            style={{
                              position: "absolute",
                              top: "6px",
                              right: "6px",
                              width: "24px",
                              height: "24px",
                              borderRadius: "50%",
                              border: "none",
                              background: "#dc2626",
                              color: "#fff",
                              fontSize: "14px",
                              lineHeight: 1,
                              fontWeight: 700,
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center"
                            }}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="es-actions">
                  <button type="button" className="es-btn-back" onClick={() => setActiveStep(isAqiqah || isKhitan ? 2 : 3)}>← Kembali</button>
                  <button
                    type="button"
                    className="es-btn-next"
                    disabled={isGalleryUploading}
                    onClick={() => { setActiveStep(5); setMaxUnlockedStep(prev => Math.max(prev, 5)); }}
                  >
                    {isGalleryUploading ? "Mengunggah foto..." : "Lanjutkan →"}
                  </button>
                </div>
              </div>
            );
          })()}

          {/* STEP 5: OTHER SETTINGS */}
          {activeStep === 5 && (
            <form onSubmit={handleSaveStep5} className="form-section">
              <h2 className="es-title" style={{ fontSize: "1.5rem", marginBottom: "0.4rem" }}>
                {isAqiqah ? "📜 Kutipan Hadits Aqiqah" : isKhitan ? "📜 Kutipan Hadits & Doa Khitanan" : "💬 Kutipan Sampul / Cover Quote"}
              </h2>
              <p style={{ fontSize: "0.82rem", color: "var(--text-muted, #aaa)", marginBottom: "0.8rem" }}>Pilih dari template atau tulis sendiri.</p>
              <div className="form-group">
                {(isAqiqah || isKhitan || defaultCoverQuotesList.length > 0) && (
                  <div style={{ position: "relative", marginBottom: "10px" }}>
                    <button
                      type="button"
                      onClick={() => { setCoverQuoteDropdownOpen(o => !o); setBlessingDropdownOpen(false); setQuoteDropdownOpen(false); setMusicDropdownOpen(false); }}
                      style={{
                        width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
                        padding: "10px 14px", borderRadius: "8px", cursor: "pointer",
                        background: "var(--surface)", border: "1.5px solid var(--border)",
                        color: quote.content ? "var(--dark)" : "var(--muted)",
                        fontSize: "0.85rem", fontWeight: 500, textAlign: "left", gap: "8px"
                      }}
                    >
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
                        {quote.content
                          ? `✓ ${quote.content.slice(0, 55)}${quote.content.length > 55 ? "..." : ""}`
                          : isAqiqah ? "📋 Pilih dari template hadits aqiqah..." : isKhitan ? "📋 Pilih dari template hadits & doa khitanan..." : "📋 Pilih dari template kutipan sampul..."}
                      </span>
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ transform: coverQuoteDropdownOpen ? "rotate(180deg)" : "none", transition: "transform 0.2s", flexShrink: 0 }}>
                        <path d="M2 4L6 8L10 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    </button>
                    {coverQuoteDropdownOpen && (
                      <div style={{
                        position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, zIndex: 200,
                        background: "#fff", border: "1.5px solid var(--border, #e5e4e7)",
                        borderRadius: "10px", overflow: "hidden", boxShadow: "0 8px 32px rgba(181,101,42,0.12)",
                        maxHeight: "280px", overflowY: "auto"
                      }}>
                        {(isAqiqah ? [
                          { id: 'aq1', content: "“Setiap anak tergadai (tergadaikan) dengan aqiqahnya. Disembelihkan (hewan) untuknya pada hari ketujuh, dicukur rambutnya, dan diberi nama.”", source: "(HR. An-Nasa’i & Tirmidzi)" },
                          { id: 'aq2', content: "“Anak laki-laki diaqiqahi dengan dua ekor domba yang setara, sedangkan anak perempuan diaqiqahi dengan satu ekor domba.”", source: "(HR. Abu Dawud & Tirmidzi)" }
                        ] : isKhitan ? [
                          { id: 'kh1', content: "“الْفِطْرَةُ خَمْسٌ: الْخِتَانُ وَالاِسْتِحْدَادُ وَقَصُّ الشَّارِبِ وَقَلْمُ الأَظْفَارِ وَنَتْفُ الإِبْطِ”\n\n- Fitrah itu ada lima: khitan, mencukur bulu kemaluan, memotong kumis, memotong kuku, dan mencabut bulu ketiak.", source: "(HR. Bukhari no. 5889 & Muslim no. 257)" },
                          { id: 'kh2', content: "“Ya Allah, berkahilah putra kami, jadikanlah ia anak yang soleh, sehat wal afiat, dan berbakti kepada kedua orang tua serta agama-Mu.”", source: "(Doa Tasyakuran Khitan)" }
                        ] : defaultCoverQuotesList).map((q, idx) => {
                          const isSelected = quote.content === q.content;
                          return (
                            <div key={q.id}
                              onClick={() => { setQuote({ content: q.content, source: q.source || "" }); setCoverQuoteDropdownOpen(false); }}
                              style={{
                                padding: "12px 14px", cursor: "pointer",
                                background: isSelected ? "rgba(181,101,42,0.08)" : "transparent",
                                borderBottom: "1px solid var(--border, #e5e4e7)",
                                transition: "background 0.1s"
                              }}
                              onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = "rgba(181,101,42,0.04)"; }}
                              onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = "transparent"; }}
                            >
                              <div style={{ fontSize: "0.82rem", color: isSelected ? "var(--brand, #b5652a)" : "var(--dark, #1a1208)", lineHeight: 1.55, whiteSpace: "pre-line" }}>
                                "{q.content}"
                              </div>
                              {q.source && <div style={{ fontSize: "0.7rem", color: "var(--muted, #888)", marginTop: "3px" }}>— {q.source}</div>}
                              {isSelected && <div style={{ fontSize: "0.68rem", color: "var(--brand, #b5652a)", marginTop: "4px", fontWeight: 600 }}>✓ Terpilih</div>}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
                <label className="es-label">{isAqiqah ? "Isi Hadits Aqiqah" : isKhitan ? "Isi Hadits / Doa Khitanan" : "Isi Kutipan Sampul"}</label>
                <textarea 
                  className="es-input" 
                  rows={3} 
                  placeholder={isAqiqah ? "“Setiap anak tergadai (tergadaikan) dengan aqiqahnya. Disembelihkan (hewan) untuknya pada hari ketujuh, dicukur rambutnya, dan diberi nama.”" : isKhitan ? "“Ya Allah, berkahilah putra kami, jadikanlah ia anak yang soleh, sehat wal afiat...”" : "Kutipan ayat atau kata mutiara..."} 
                  value={quote.content} 
                  onChange={(e) => setQuote(prev => ({ ...prev, content: e.target.value }))} 
                />
              </div>
              <div className="form-group">
                <label className="es-label">{isAqiqah || isKhitan ? "Sumber Hadits / Doa" : "Sumber Kutipan Sampul"}</label>
                <input 
                  type="text" 
                  className="es-input" 
                  placeholder={isAqiqah ? "(HR. An-Nasa’i & Tirmidzi)" : isKhitan ? "(HR. Bukhari no. 5889 & Muslim no. 257)" : "e.g. QS. Ar-Rum: 21"} 
                  value={quote.source} 
                  onChange={(e) => setQuote(prev => ({ ...prev, source: e.target.value }))} 
                />
              </div>

              {!isAqiqah && !isKhitan && (
                <>
                  <div className="es-divider" />

                  <h2 className="es-title" style={{ fontSize: "1.5rem", marginBottom: "0.4rem" }}>💬 Kutipan Bawah / Footer Quote</h2>
                  <p style={{ fontSize: "0.82rem", color: "var(--text-muted, #aaa)", marginBottom: "0.8rem" }}>Pilih dari template atau tulis sendiri.</p>
                  <div className="form-group">
                    {defaultQuotesList.length > 0 && (
                      <div style={{ position: "relative", marginBottom: "10px" }}>
                        <button
                          type="button"
                          onClick={() => { setQuoteDropdownOpen(o => !o); setBlessingDropdownOpen(false); setMusicDropdownOpen(false); setCoverQuoteDropdownOpen(false); }}
                          style={{
                            width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
                            padding: "10px 14px", borderRadius: "8px", cursor: "pointer",
                            background: "var(--surface)", border: "1.5px solid var(--border)",
                            color: footerQuote.content ? "var(--dark)" : "var(--muted)",
                            fontSize: "0.85rem", fontWeight: 500, textAlign: "left", gap: "8px"
                          }}
                        >
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
                            {footerQuote.content
                              ? `✓ ${footerQuote.content.slice(0, 55)}${footerQuote.content.length > 55 ? "..." : ""}`
                              : "📋 Pilih dari template kutipan..."}
                          </span>
                          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ transform: quoteDropdownOpen ? "rotate(180deg)" : "none", transition: "transform 0.2s", flexShrink: 0 }}>
                            <path d="M2 4L6 8L10 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                          </svg>
                        </button>
                        {quoteDropdownOpen && (
                          <div style={{
                            position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, zIndex: 200,
                            background: "#fff", border: "1.5px solid var(--border, #e5e4e7)",
                            borderRadius: "10px", overflow: "hidden", boxShadow: "0 8px 32px rgba(181,101,42,0.12)"
                          }}>
                            {defaultQuotesList.map((q, idx) => {
                              const isSelected = footerQuote.content === q.content;
                              return (
                                <div key={q.id}
                                  onClick={() => { setFooterQuote(prev => ({ ...prev, content: q.content })); setQuoteDropdownOpen(false); }}
                                  style={{
                                    padding: "12px 14px", cursor: "pointer",
                                    background: isSelected ? "rgba(181,101,42,0.08)" : "transparent",
                                    borderBottom: idx < defaultQuotesList.length - 1 ? "1px solid var(--border, #e5e4e7)" : "none",
                                    transition: "background 0.1s"
                                  }}
                                  onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = "rgba(181,101,42,0.04)"; }}
                                  onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = "transparent"; }}
                                >
                                  <div style={{ fontSize: "0.82rem", color: isSelected ? "var(--brand, #b5652a)" : "var(--dark, #1a1208)", lineHeight: 1.55 }}>
                                    "{q.content}"
                                  </div>
                                  {q.source && <div style={{ fontSize: "0.7rem", color: "var(--muted, #888)", marginTop: "3px" }}>— {q.source}</div>}
                                  {isSelected && <div style={{ fontSize: "0.68rem", color: "var(--brand, #b5652a)", marginTop: "4px", fontWeight: 600 }}>✓ Terpilih</div>}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                    <label className="es-label">Atau tulis sendiri</label>
                    <textarea 
                      className="es-input" 
                      rows={3} 
                      placeholder="Cinta bukan tentang berapa lama kamu menunggu..." 
                      value={footerQuote.content} 
                      onChange={(e) => setFooterQuote(prev => ({ ...prev, content: e.target.value }))} 
                    />
                  </div>
                </>
              )}

              <div className="es-divider" />

              <h2 className="es-title" style={{ fontSize: "1.5rem", marginBottom: "0.4rem" }}>🙏 Ucapan & Doa Pembuka</h2>
              <p style={{ fontSize: "0.82rem", color: "var(--text-muted, #aaa)", marginBottom: "0.8rem" }}>Pilih dari template atau tulis sendiri.</p>
              <div className="form-group">
                {(isAqiqah || isKhitan || defaultBlessingsList.length > 0) && (
                  <div style={{ position: "relative", marginBottom: "10px" }}>
                    <button
                      type="button"
                      onClick={() => { setBlessingDropdownOpen(o => !o); setQuoteDropdownOpen(false); setMusicDropdownOpen(false); setCoverQuoteDropdownOpen(false); }}
                      style={{
                        width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
                        padding: "10px 14px", borderRadius: "8px", cursor: "pointer",
                        background: "var(--surface)", border: "1.5px solid var(--border)",
                        color: blessing.content ? "var(--dark)" : "var(--muted)",
                        fontSize: "0.85rem", fontWeight: 500, textAlign: "left", gap: "8px"
                      }}
                    >
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
                        {blessing.content
                          ? `✓ ${blessing.content.slice(0, 55)}${blessing.content.length > 55 ? "..." : ""}`
                          : isAqiqah ? "📋 Pilih dari template ucapan aqiqah..." : isKhitan ? "📋 Pilih dari template ucapan khitanan..." : "📋 Pilih dari template ucapan & doa..."}
                      </span>
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ transform: blessingDropdownOpen ? "rotate(180deg)" : "none", transition: "transform 0.2s", flexShrink: 0 }}>
                        <path d="M2 4L6 8L10 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    </button>
                    {blessingDropdownOpen && (
                      <div style={{
                        position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, zIndex: 200,
                        background: "#fff", border: "1.5px solid var(--border, #e5e4e7)",
                        borderRadius: "10px", overflow: "hidden", boxShadow: "0 8px 32px rgba(181,101,42,0.12)",
                        maxHeight: "280px", overflowY: "auto"
                      }}>
                        {(isAqiqah ? [
                          { id: 'b1', content: "Dengan memohon rahmat dan ridho Allah Subhanahu Wa Ta’ala, insyaaAllah kami akan menyelenggarakan acara Tasyakuran Aqiqah anak kami :" },
                          { id: 'b2', content: "Assalamu’alaikum Warahmatullahi Wabarakatuh.\nDengan memohon rahmat dan ridho Allah SWT, kami mengundang Bapak/Ibu/Saudara/i untuk hadir pada Tasyakuran Aqiqah putra/putri kami." }
                        ] : isKhitan ? [
                          { id: 'bk1', content: "Dengan memohon rahmat dan ridho Allah Subhanahu Wa Ta’ala, kami mengundang Bapak/Ibu/Saudara/i untuk menghadiri acara Tasyakuran Khitanan putra kami :" },
                          { id: 'bk2', content: "Assalamu’alaikum Warahmatullahi Wabarakatuh.\nTanpa mengurangi rasa hormat, kami bermaksud menyelenggarakan acara Syukuran Khitanan anak kami." }
                        ] : defaultBlessingsList).map((b, idx) => {
                          const isSelected = blessing.content === b.content;
                          return (
                            <div key={b.id}
                              onClick={() => { setBlessing(prev => ({ ...prev, content: b.content })); setBlessingDropdownOpen(false); }}
                              style={{
                                padding: "12px 14px", cursor: "pointer",
                                background: isSelected ? "rgba(181,101,42,0.08)" : "transparent",
                                borderBottom: "1px solid var(--border, #e5e4e7)",
                                transition: "background 0.1s"
                              }}
                              onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = "rgba(181,101,42,0.04)"; }}
                              onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = "transparent"; }}
                            >
                              <div style={{ fontSize: "0.82rem", color: isSelected ? "var(--brand, #b5652a)" : "var(--dark, #1a1208)", lineHeight: 1.55 }}>
                                {b.content}
                              </div>
                              {isSelected && <div style={{ fontSize: "0.68rem", color: "var(--brand, #b5652a)", marginTop: "4px", fontWeight: 600 }}>✓ Terpilih</div>}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
                <label className="es-label">Atau tulis sendiri</label>
                <textarea 
                  className="es-input" 
                  rows={3} 
                  placeholder={isAqiqah 
                    ? "Dengan memohon rahmat dan ridho Allah Subhanahu Wa Ta’ala, insyaaAllah kami akan menyelenggarakan acara Tasyakuran Aqiqah anak kami :" 
                    : "Pesan ucapan doa untuk tamu..."} 
                  value={blessing.content} 
                  onChange={(e) => setBlessing(prev => ({ ...prev, content: e.target.value }))} 
                />
              </div>

              <div className="es-divider" />

              {(!isFree || isKhitan) && (
                <>
                  <h2 className="es-title" style={{ fontSize: "1.5rem", marginBottom: "0.5rem" }}>🎵 Musik Latar</h2>
                  <p style={{ fontSize: "0.82rem", color: "var(--text-muted, #aaa)", marginBottom: "1rem" }}>
                    {isKhitan
                      ? `Unggah file lagu MP3 sendiri (khusus ekstensi .mp3, maks. ${MAX_MUSIC_SIZE_MB} MB). Lagu akan langsung terunggah otomatis.`
                      : `Pilih lagu dari daftar bawaan atau unggah file MP3 sendiri (khusus ekstensi .mp3, maks. ${MAX_MUSIC_SIZE_MB} MB).`}
                  </p>

                  <div className="form-group">
                    {/* Mode Toggle: Default vs Upload MP3 (hidden for Khitan since Khitan is custom upload only) */}
                    {!isKhitan && (
                      <div style={{ display: "flex", gap: "12px", marginBottom: "12px" }}>
                        <button
                          type="button"
                          onClick={() => {
                            setMusicType("default");
                            setMusicFile(null);
                            setMusicPreviewUrl("");
                            setMusicUpload(null);
                            setMusicError("");
                            if (musicInputRef.current) musicInputRef.current.value = "";
                          }}
                          style={{
                            flex: 1,
                            padding: "10px 14px",
                            borderRadius: "10px",
                            border: "1px solid " + (musicType === "default" ? "var(--brand)" : "var(--border)"),
                            background: musicType === "default" ? "var(--brand)" : "rgba(255,255,255,0.02)",
                            color: musicType === "default" ? "#fff" : "var(--text)",
                            fontSize: "13px",
                            fontWeight: 600,
                            cursor: "pointer",
                            transition: "all 0.2s ease",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: "6px"
                          }}
                        >
                          <i className="ti ti-music" style={{ fontSize: "14px" }}></i>
                          Pilih Lagu Default
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMusicType("upload");
                            setMusicDropdownOpen(false);
                            setMusicError("");
                          }}
                          style={{
                            flex: 1,
                            padding: "10px 14px",
                            borderRadius: "10px",
                            border: "1px solid " + (musicType === "upload" ? "var(--brand)" : "var(--border)"),
                            background: musicType === "upload" ? "var(--brand)" : "rgba(255,255,255,0.02)",
                            color: musicType === "upload" ? "#fff" : "var(--text)",
                            fontSize: "13px",
                            fontWeight: 600,
                            cursor: "pointer",
                            transition: "all 0.2s ease",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: "6px"
                          }}
                        >
                          <i className="ti ti-upload" style={{ fontSize: "14px" }}></i>
                          Upload MP3 Sendiri
                        </button>
                      </div>
                    )}

                    {!isKhitan && musicType === "default" ? (
                      <div style={{ position: "relative", marginBottom: "10px" }}>
                        <button
                          type="button"
                          onClick={() => { setMusicDropdownOpen(o => !o); setBlessingDropdownOpen(false); setQuoteDropdownOpen(false); setCoverQuoteDropdownOpen(false); }}
                          style={{
                            width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
                            padding: "10px 14px", borderRadius: "8px", cursor: "pointer",
                            background: "var(--surface)", border: "1.5px solid var(--border)",
                            color: music.url ? "var(--dark)" : "var(--muted)",
                            fontSize: "0.85rem", fontWeight: 500, textAlign: "left", gap: "8px"
                          }}
                        >
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
                            {music.url
                              ? `✓ ${music.title}${music.artist ? ` - ${music.artist}` : ""}`
                              : "🔇 Tanpa Musik"}
                          </span>
                          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ transform: musicDropdownOpen ? "rotate(180deg)" : "none", transition: "transform 0.2s", flexShrink: 0 }}>
                            <path d="M2 4L6 8L10 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                          </svg>
                        </button>
                        {musicDropdownOpen && (
                          <div style={{
                            position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, zIndex: 200,
                            background: "#fff", border: "1.5px solid var(--border, #e5e4e7)",
                            borderRadius: "10px", overflow: "hidden", boxShadow: "0 8px 32px rgba(181,101,42,0.12)",
                            maxHeight: "280px", overflowY: "auto"
                          }}>
                            {/* Opsi Tanpa Musik */}
                            <div
                              onClick={() => { setMusic({ title: "", artist: "", url: "", autoplay: true }); setMusicDropdownOpen(false); }}
                              style={{
                                padding: "12px 14px", cursor: "pointer",
                                background: !music.url ? "rgba(181,101,42,0.08)" : "transparent",
                                borderBottom: defaultMusicList.length > 0 ? "1px solid var(--border, #e5e4e7)" : "none",
                                transition: "background 0.1s",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between"
                              }}
                              onMouseEnter={e => { if (music.url) e.currentTarget.style.background = "rgba(181,101,42,0.04)"; }}
                              onMouseLeave={e => { if (music.url) e.currentTarget.style.background = "transparent"; }}
                            >
                              <div>
                                <div style={{ fontSize: "0.82rem", fontWeight: 600, color: !music.url ? "var(--brand, #b5652a)" : "var(--dark, #1a1208)" }}>
                                  🔇 Tanpa Musik
                                </div>
                                <div style={{ fontSize: "0.72rem", color: "var(--muted, #888)", marginTop: "2px" }}>
                                  Tidak menggunakan musik latar
                                </div>
                              </div>
                              {!music.url && <div style={{ fontSize: "0.68rem", color: "var(--brand, #b5652a)", fontWeight: 600 }}>✓ Terpilih</div>}
                            </div>

                            {/* List Lagu Default */}
                            {defaultMusicList.length > 0 ? (
                              defaultMusicList.map((song, idx) => {
                                const songUrl = `${song.url}`;
                                const isSelected = music.url === songUrl;
                                return (
                                  <div key={song.id}
                                    onClick={() => { setMusic({ title: song.title, artist: song.artist || "", url: songUrl, autoplay: true }); setMusicDropdownOpen(false); }}
                                    style={{
                                      padding: "12px 14px", cursor: "pointer",
                                      background: isSelected ? "rgba(181,101,42,0.08)" : "transparent",
                                      borderBottom: idx < defaultMusicList.length - 1 ? "1px solid var(--border, #e5e4e7)" : "none",
                                      transition: "background 0.1s",
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "space-between"
                                    }}
                                    onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = "rgba(181,101,42,0.04)"; }}
                                    onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = "transparent"; }}
                                  >
                                    <div>
                                      <div style={{ fontSize: "0.82rem", fontWeight: 600, color: isSelected ? "var(--brand, #b5652a)" : "var(--dark, #1a1208)" }}>
                                        🎵 {song.title}
                                      </div>
                                      {song.artist && (
                                        <div style={{ fontSize: "0.72rem", color: "var(--muted, #888)", marginTop: "2px" }}>
                                          {song.artist}
                                        </div>
                                      )}
                                    </div>
                                    {isSelected && <div style={{ fontSize: "0.68rem", color: "var(--brand, #b5652a)", fontWeight: 600 }}>✓ Terpilih</div>}
                                  </div>
                                );
                              })
                            ) : (
                              <div style={{ padding: "12px 14px", fontSize: "0.78rem", color: "var(--muted, #888)", fontStyle: "italic", textAlign: "center" }}>
                                Belum ada pilihan musik default untuk {isAqiqah ? "Aqiqah" : isKhitan ? "Khitan" : "kategori ini"}.
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div style={{ padding: "14px", borderRadius: "10px", background: "var(--surface)", border: "1.5px dashed rgba(181,101,42,0.35)" }}>
                        <label className="es-label" style={{ display: "block", marginBottom: "6px" }}>
                          Pilih File MP3 (Khusus .mp3 • Maks. {MAX_MUSIC_SIZE_MB} MB)
                        </label>
                        <input
                          ref={musicInputRef}
                          type="file"
                          className="es-input"
                          accept=".mp3"
                          disabled={musicUpload?.status === "uploading"}
                          onChange={handleMusicFileChange}
                        />
                        <div style={{ fontSize: "0.75rem", color: "var(--muted, #888)", marginTop: "6px", lineHeight: 1.5 }}>
                          Hanya ekstensi <strong>.mp3</strong> • Ukuran maksimal <strong>{MAX_MUSIC_SIZE_MB} MB</strong>. Begitu dipilih, lagu langsung diunggah otomatis &amp; lagu sebelumnya otomatis dihapus.
                        </div>

                        {musicError && (
                          <div style={{ marginTop: "8px", padding: "8px 12px", borderRadius: "8px", background: "#fef2f2", border: "1px solid #fecaca", color: "#dc2626", fontSize: "0.8rem", fontWeight: 600 }}>
                            ⚠️ {musicError}
                          </div>
                        )}

                        {musicUpload && (musicUpload.status === "uploading" || musicUpload.status === "done") && (
                          <div style={{ marginTop: "10px", padding: "12px", borderRadius: "8px", background: "rgba(181,101,42,0.08)", border: "1px solid rgba(181,101,42,0.28)" }}>
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "6px" }}>
                              <span style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--dark)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                🎵 {musicUpload.fileName} ({musicUpload.fileSizeMb} MB)
                              </span>
                              <span style={{ fontSize: "0.78rem", fontWeight: 700, color: musicUpload.status === "done" ? "#15803d" : "var(--brand)", flexShrink: 0 }}>
                                {musicUpload.status === "done" ? "✓ 100%" : `${musicUpload.progress}%`}
                              </span>
                            </div>
                            <div style={{ width: "100%", height: "8px", borderRadius: "999px", background: "rgba(181,101,42,0.16)", overflow: "hidden" }}>
                              <div
                                style={{
                                  width: `${musicUpload.progress}%`,
                                  height: "100%",
                                  background: musicUpload.status === "done" ? "#16a34a" : "var(--brand, #b5652a)",
                                  borderRadius: "999px",
                                  transition: "width 0.15s ease-out"
                                }}
                              />
                            </div>
                            <div style={{ fontSize: "0.72rem", color: "var(--muted)", marginTop: "5px" }}>
                              {musicUpload.status === "done" ? "Upload selesai!" : "Sedang mengunggah lagu ke server..."}
                            </div>
                          </div>
                        )}

                        {!musicUpload && isCustomMusicUrl(music.url) && (
                          <div style={{ marginTop: "10px", padding: "10px 12px", borderRadius: "8px", background: "rgba(34,197,94,0.08)", border: "1px solid rgba(34,197,94,0.25)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
                            <div style={{ overflow: "hidden" }}>
                              <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#15803d", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                ✓ Lagu custom aktif: {music.title || "Custom Audio"}
                              </div>
                              <div style={{ fontSize: "0.72rem", color: "var(--muted)" }}>
                                Pilih file .mp3 baru di atas untuk mengganti &amp; otomatis menghapus file lama.
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={handleClearCustomMusic}
                              style={{ background: "none", border: "none", color: "#dc2626", fontSize: "0.78rem", fontWeight: 700, cursor: "pointer", flexShrink: 0 }}
                            >
                              Hapus
                            </button>
                          </div>
                        )}

                        {isCustomMusicUrl(music.url) && (
                          <div style={{ marginTop: "10px" }}>
                            <label className="es-label" style={{ display: "block", marginBottom: "4px" }}>Judul Lagu (Opsional)</label>
                            <input
                              type="text"
                              className="es-input"
                              placeholder="Contoh: Lagu Spesial Kami"
                              value={music.title}
                              onChange={(e) => setMusic(prev => ({ ...prev, title: e.target.value }))}
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {(musicPreviewUrl || music.url) && (
                      <div style={{ marginTop: "14px", padding: "12px 14px", borderRadius: "10px", background: "rgba(201,169,110,0.08)", border: "1px solid rgba(201,169,110,0.2)" }}>
                        <div style={{ fontSize: "0.75rem", color: "var(--primary, #c9a96e)", marginBottom: "8px", fontWeight: 600 }}>
                          🎵 Preview: {music.title || musicFile?.name || "Musik Latar"}
                        </div>
                        <audio key={musicPreviewUrl || music.url} controls src={musicPreviewUrl || music.url} style={{ width: "100%", borderRadius: "6px", height: "36px" }} />
                      </div>
                    )}
                  </div>
                </>
              )}

              <div className="es-divider" />

              {(!isFree || isAqiqah || isKhitan) && (
                <>
                  <h2 className="es-title" style={{ fontSize: "1.5rem", marginBottom: "1rem" }}>
                    {isAqiqah || isKhitan ? "🎁 Hadiah & Rekening (Opsional)" : "🎁 Hadiah Pernikahan & Rekening (Opsional)"}
                  </h2>
                  <div className="form-group">
                    <label className="es-label">Pesan Hadiah / Gift Message</label>
                    <select
                      className="es-input"
                      style={{ marginBottom: "8px", background: "rgba(255,255,255,0.02)", color: "var(--text)" }}
                      value={gift.message}
                      onChange={(e) => {
                        if (e.target.value) {
                          setGift(prev => ({ ...prev, message: e.target.value }));
                        }
                      }}
                    >
                      <option value="">-- Pilih Contoh Template Pesan (Opsional) --</option>
                      {isAqiqah || isKhitan ? (
                        <>
                          <option value="Doa Restu Anda merupakan karunia yang sangat berarti bagi kami. Namun jika memberi adalah ungkapan tanda kasih Anda, Anda dapat memberi kado secara cashless.">
                            Template 1: Doa Restu Anda merupakan karunia yang sangat berarti... (Cashless)
                          </option>
                          <option value="Bagi keluarga dan sahabat yang ingin memberikan kado / hadiah untuk buah hati kami, dapat disalurkan melalui rekening di bawah ini.">
                            Template 2: Bagi keluarga dan sahabat yang ingin memberikan kado...
                          </option>
                          <option value="Kebahagiaan dan kehangatan doa restu Anda sangat berarti bagi buah hati kami. Jika ingin memberikan tanda kasih, dapat disalurkan melalui rekening berikut.">
                            Template 3: Kebahagiaan dan kehangatan doa restu Anda...
                          </option>
                        </>
                      ) : (
                        <>
                          <option value="Doa Restu Anda merupakan karunia yang sangat berarti bagi kami. Namun jika memberi adalah ungkapan tanda kasih Anda, Anda dapat memberi kado secara cashless.">
                            Template 1: Doa Restu Anda merupakan karunia yang sangat berarti... (Cashless)
                          </option>
                          <option value="Bagi keluarga dan sahabat yang ingin memberikan kado / hadiah untuk buah hati kami, dapat disalurkan melalui rekening di bawah ini.">
                            Template 2: Bagi keluarga dan sahabat yang ingin memberikan kado...
                          </option>
                          <option value="Doa Restu Anda merupakan karunia yang sangat berarti bagi kami. Namun jika Anda ingin memberikan hadiah, dapat disalurkan melalui rekening di bawah ini.">
                            Template 3: Doa Restu Anda merupakan karunia... (Rekening)
                          </option>
                          <option value="Terima kasih telah menambah semangat kegembiraan pernikahan kami dengan kehadiran dan hadiah indah Anda.">
                            Template 4: Terima kasih telah menambah semangat kegembiraan pernikahan kami...
                          </option>
                        </>
                      )}
                    </select>
                    <textarea 
                      className="es-input" 
                      rows={3} 
                      placeholder={isAqiqah 
                        ? "Doa Restu Anda merupakan karunia yang sangat berarti bagi kami. Namun jika memberi adalah ungkapan tanda kasih Anda, Anda dapat memberi kado secara cashless." 
                        : "Atau ketik pesan custom..."} 
                      value={gift.message} 
                      onChange={(e) => setGift(prev => ({ ...prev, message: e.target.value }))} 
                    />
                  </div>

                  <div className="form-group">
                    <label className="es-label">Alamat Pengiriman Kado Fisik</label>
                    <textarea className="es-input" rows={3} placeholder="Alamat lengkap penerima kado..." value={gift.shipping_address} onChange={(e) => setGift(prev => ({ ...prev, shipping_address: e.target.value }))} />
                  </div>

                  <div className="form-group">
                    <label className="es-label">Daftar Rekening / E-Wallet</label>
                    {bankAccounts.length > 0 && (
                      <div style={{ marginBottom: "12px", background: "rgba(255,255,255,0.03)", padding: "10px", borderRadius: "8px" }}>
                        {bankAccounts.map((b, idx) => (
                          <div key={idx} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem", marginBottom: "6px", borderBottom: "1px solid rgba(255,255,255,0.1)", paddingBottom: "6px" }}>
                            <div>
                              <strong style={{ color: "var(--brand)" }}>{b.bank_name}</strong><br />
                              {b.account_number} a/n {b.account_holder}
                            </div>
                            <button type="button" onClick={() => handleDeleteBank(idx)} style={{ color: "red", background: "none", border: "none", cursor: "pointer" }}>Hapus</button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "8px", background: "rgba(255,255,255,0.02)", padding: "12px", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.05)" }}>
                      <input type="text" className="es-input" style={{ marginBottom: "8px" }} placeholder="Nama Bank / E-Wallet (misal: BCA, OVO)" value={newBank.bank_name} onChange={(e) => setNewBank(prev => ({ ...prev, bank_name: e.target.value }))} />
                      <input type="text" className="es-input" style={{ marginBottom: "8px" }} placeholder="Nomor Rekening" value={newBank.account_number} onChange={(e) => setNewBank(prev => ({ ...prev, account_number: e.target.value }))} />
                      <input type="text" className="es-input" style={{ marginBottom: "8px" }} placeholder="Nama Pemilik Rekening" value={newBank.account_holder} onChange={(e) => setNewBank(prev => ({ ...prev, account_holder: e.target.value }))} />
                      <button type="button" className="btn-ghost" style={{ width: "100%", padding: "8px" }} onClick={handleAddBank}>Tambah Rekening</button>
                    </div>
                  </div>
                </>
              )}

              <div className="es-actions">
                <button type="button" className="es-btn-back" onClick={() => setActiveStep(isFree && !isAqiqah && !isKhitan ? 2 : 4)}>← Kembali</button>
                <button type="submit" className="es-btn-next" disabled={saving || musicUpload?.status === "uploading"}>
                  {musicUpload?.status === "uploading"
                    ? "Mengunggah lagu..."
                    : saving
                      ? "Menyimpan..."
                      : (isFree ? "Selesai & Aktifkan →" : "Simpan & Lanjutkan →")}
                </button>
              </div>
            </form>
          )}

          {/* STEP 6: REVIEW & ACTIVATE */}
          {activeStep === 6 && (
            <div className="form-section text-center">
              {invitationData?.status === 'active' ? (
                <>
                  <h2 className="es-title" style={{ fontSize: "1.5rem", marginBottom: "1rem" }}>✅ Data Undangan Berhasil Diperbarui!</h2>
                  <p style={{ fontSize: "14px", color: "var(--text)", lineHeight: 1.6, marginBottom: "1.5rem" }}>
                    Undangan Anda sudah aktif dan siap disebarkan ke tamu undangan.
                  </p>

                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                    <button
                      type="button"
                      onClick={() => navigate(`/share/${slug}`, { state: { inv: invitationData } })}
                      className="btn-solid"
                      style={{
                        display: "block",
                        width: "100%",
                        textAlign: "center",
                        background: "#3b82f6",
                        color: "#fff",
                        padding: "14px",
                        borderRadius: "var(--radius-sm)",
                        fontWeight: 800,
                        fontSize: "15px",
                        border: "none",
                        cursor: "pointer",
                        boxShadow: "0 4px 14px rgba(59,130,246,0.3)"
                      }}
                    >
                      📢 Sebar Undangan
                    </button>

                    <button
                      type="button"
                      onClick={() => window.open(`/template/${invitationData?.template_slug || 'amore'}/${slug}`, '_blank')}
                      className="btn-solid"
                      style={{
                        display: "block",
                        width: "100%",
                        textAlign: "center",
                        background: "#f8fafc",
                        color: "var(--dark)",
                        padding: "14px",
                        borderRadius: "var(--radius-sm)",
                        fontWeight: 700,
                        fontSize: "14px",
                        border: "1px solid var(--border)",
                        cursor: "pointer"
                      }}
                    >
                      🔍 Lihat Preview Undangan
                    </button>
                  </div>

                  <div className="es-actions">
                    <button type="button" className="es-btn-back" onClick={() => setActiveStep(5)}>← Kembali Edit</button>
                    <button type="button" className="es-btn-next" onClick={() => navigate("/dashboard")}>Kembali ke Dashboard</button>
                  </div>
                </>
              ) : (
                <>
                  <h2 className="es-title" style={{ fontSize: "1.5rem", marginBottom: "1rem" }}>🚀 Undangan Selesai Dibuat!</h2>
                  <p style={{ fontSize: "14px", color: "var(--text)", lineHeight: 1.6, marginBottom: "1.5rem" }}>
                    Undangan digital Anda saat ini tersimpan sebagai **Draf**. Untuk mengaktifkan undangan agar bisa disebarkan ke tamu undangan Anda, silakan hubungi admin kami melalui WhatsApp.
                  </p>

                  <div style={{ background: "var(--brand-light)", padding: "1.25rem", borderRadius: "var(--radius-md)", marginBottom: "1.5rem", textAlign: "left" }}>
                    <strong style={{ display: "block", fontSize: "14px", marginBottom: "5px" }}>Detail Undangan Anda:</strong>
                    <span style={{ display: "block", fontSize: "13px", color: "var(--text)" }}>ID Undangan: #{weddingId}</span>
                    <span style={{ display: "block", fontSize: "13px", color: "var(--text)" }}>Slug: {slug}</span>
                    <span style={{ display: "block", fontSize: "13px", color: "var(--text)" }}>Template: {invitationData?.template_name}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(`/activate/${slug}`, { state: { inv: invitationData } })}
                    className="btn-solid"
                    style={{
                      display: "block",
                      width: "100%",
                      textAlign: "center",
                      background: "#22c55e",
                      color: "#fff",
                      padding: "14px",
                      borderRadius: "var(--radius-sm)",
                      fontWeight: 800,
                      fontSize: "15px",
                      border: "none",
                      cursor: "pointer",
                      boxShadow: "0 4px 14px rgba(34,197,94,0.3)"
                    }}
                  >
                    🚀 Aktifkan Undangan
                  </button>

                  <div className="es-actions">
                    <button type="button" className="es-btn-back" onClick={() => setActiveStep(5)}>← Kembali</button>
                    <button type="button" className="es-btn-next" onClick={() => navigate("/")}>Kembali ke Beranda</button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── SAMPLE TIMELINE MODAL ── */}
      {showExampleModal && (
        <div style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: "rgba(0, 0, 0, 0.65)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 10000,
          padding: "20px"
        }} className="page-enter">
          <div style={{
            background: "#1c1208", // match Amore background theme
            color: "#e8ddd0",
            maxWidth: "600px",
            width: "100%",
            borderRadius: "var(--radius-md)",
            border: "1px solid rgba(181, 101, 42, 0.3)",
            display: "flex",
            flexDirection: "column",
            maxHeight: "90vh",
            boxShadow: "0 10px 30px rgba(0, 0, 0, 0.6)"
          }}>
            {/* Modal Header */}
            <div style={{
              padding: "16px 20px",
              borderBottom: "1px solid rgba(181, 101, 42, 0.15)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between"
            }}>
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, letterSpacing: "0.05em", color: "#e4a35a", fontFamily: "'Playfair Display', serif" }}>
                Contoh Perjalanan Cinta (Timeline)
              </h3>
              <button
                type="button"
                onClick={() => setShowExampleModal(false)}
                style={{
                  background: "none",
                  border: "none",
                  color: "#e8ddd0",
                  cursor: "pointer",
                  fontSize: "22px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "4px",
                  opacity: 0.7,
                  transition: "opacity 0.2s"
                }}
                onMouseOver={(e) => e.currentTarget.style.opacity = 1}
                onMouseOut={(e) => e.currentTarget.style.opacity = 0.7}
              >
                &times;
              </button>
            </div>

            {/* Modal Content (Timeline scrollable) */}
            <div style={{
              padding: "20px",
              overflowY: "auto",
              flex: 1
            }}>
              <p style={{ fontSize: "13px", color: "rgba(232, 221, 208, 0.7)", marginBottom: "20px", lineHeight: 1.6 }}>
                Berikut adalah contoh alur cerita yang runut dari Pertama Ketemu, Kenalan, Lamaran, hingga Pernikahan untuk mempercantik undangan Anda:
              </p>

              {/* Replica timeline of Amore style */}
              <div style={{
                position: "relative",
                paddingLeft: "24px",
                borderLeft: "2px solid rgba(181, 101, 42, 0.25)",
                display: "flex",
                flexDirection: "column",
                gap: "24px",
                margin: "10px 0"
              }}>
                {[
                  {
                    date: "10 Januari 2020",
                    title: "Pertama Ketemu",
                    desc: "Secara tidak sengaja kami berpapasan di sebuah kedai kopi. Tatapan singkat yang menumbuhkan rasa penasaran untuk saling mengenal lebih dalam.",
                    img: "/images/timeline_meet.png"
                  },
                  {
                    date: "15 Februari 2020",
                    title: "Kenalan Lebih Dekat",
                    desc: "Setelah bertukar kontak, kami mulai rutin berkomunikasi. Menemukan banyak kecocokan, hobi yang sama, serta visi masa depan yang saling melengkapi.",
                    img: "/images/timeline_know.png"
                  },
                  {
                    date: "25 Desember 2024",
                    title: "Momen Lamaran (Proposal)",
                    desc: "Dengan restu tulus dari kedua keluarga besar, kami memantapkan hati untuk mengikat komitmen suci kami menuju jenjang pernikahan.",
                    img: "/images/timeline_proposal.png"
                  },
                  {
                    date: "20 Juni 2025",
                    title: "Hari Pernikahan (Akad & Resepsi)",
                    desc: "Hari bersejarah di mana kami mengucapkan janji suci di hadapan Allah SWT untuk saling menyayangi, membimbing, dan menjaga selamanya.",
                    img: "/images/timeline_wedding.png"
                  }
                ].map((item, idx) => (
                  <div key={idx} style={{ position: "relative" }}>
                    {/* timeline node badge */}
                    <div style={{
                      position: "absolute",
                      left: "-31px",
                      top: "2px",
                      width: "12px",
                      height: "12px",
                      borderRadius: "50%",
                      background: "#b5652a",
                      border: "2px solid #1c1208",
                      boxShadow: "0 0 0 3px rgba(181, 101, 42, 0.25)"
                    }} />

                    {/* timeline node content */}
                    <div>
                      <span style={{ fontSize: "11px", color: "#e4a35a", fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase" }}>
                        {item.date}
                      </span>
                      <h4 style={{ margin: "4px 0 8px", fontSize: "14px", fontWeight: 700, color: "#fff" }}>
                        {item.title}
                      </h4>
                      {item.img && (
                        <div style={{
                          width: "100%",
                          maxHeight: "150px",
                          overflow: "hidden",
                          borderRadius: "6px",
                          border: "1px solid rgba(181, 101, 42, 0.2)",
                          marginBottom: "8px",
                          background: "#000"
                        }}>
                          <img
                            src={item.img}
                            alt={item.title}
                            style={{ width: "100%", height: "150px", objectFit: "cover" }}
                          />
                        </div>
                      )}
                      <p style={{ margin: 0, fontSize: "12.5px", color: "rgba(232, 221, 208, 0.8)", lineHeight: 1.6 }}>
                        {item.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Modal Footer */}
            <div style={{
              padding: "12px 20px",
              borderTop: "1px solid rgba(181, 101, 42, 0.15)",
              display: "flex",
              justifyContent: "flex-end"
            }}>
              <button
                type="button"
                className="btn-solid"
                onClick={() => setShowExampleModal(false)}
                style={{
                  padding: "8px 16px",
                  fontSize: "13px",
                  borderRadius: "6px",
                  background: "#b5652a",
                  color: "#fff",
                  border: "none",
                  cursor: "pointer",
                  fontWeight: 700
                }}
              >
                Tutup Contoh
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          background: '#0f172a',
          color: '#f8fafc',
          padding: '12px 24px',
          borderRadius: '8px',
          boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.2), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
          zIndex: 2500,
          fontWeight: '500',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          animation: 'fadein 0.3s ease-out'
        }}>
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          {toastMessage}
        </div>
      )}
    </div>
  );

  // Helper helper
  function setAddDate(e, setter) {
    setter(prev => ({ ...prev, event_date: e.target.value }));
  }
}
