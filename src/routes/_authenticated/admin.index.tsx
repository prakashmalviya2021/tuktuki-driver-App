import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, MapPin, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/components/language";
import { PlaceInput } from "@/components/place-input";
import { compressImage } from "@/lib/image-compress";
import { currentPosition, reverseGeocode, type Place } from "@/lib/geo";

export const Route = createFileRoute("/_authenticated/admin/")({
  head: () => ({
    meta: [
      { title: "Advertisement manager · Tuktuki" },
      {
        name: "description",
        content: "Manage local Tuktuki advertisements and their city coverage.",
      },
      { property: "og:title", content: "Tuktuki advertisement manager" },
      {
        property: "og:description",
        content: "Manage local advertisements and their city coverage.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdsAdmin,
});

function AdsAdmin() {
  const { t } = useLanguage();
  const [locating, setLocating] = useState(false);
  const ads = useQuery({
    queryKey: ["admin-ads"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("advertisements")
        .select("*")
        .order("sort_order")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return Promise.all(
        data.map(async (a) => ({
          ...a,
          preview: /^https?:/.test(a.banner_url)
            ? a.banner_url
            : (await supabase.storage.from("ad-banners").createSignedUrl(a.banner_url, 3600)).data
                ?.signedUrl,
        }))
      );
    },
  });

  const [headline, setHeadline] = useState("");
  const [targetUrl, setTargetUrl] = useState("");
  const [targetAudience, setTargetAudience] = useState("both");
  const [bannerFiles, setBannerFiles] = useState<File[]>([]);
  const [radiusKm, setRadiusKm] = useState(50);
  const [cityName, setCityName] = useState("Ashta");
  const [lat, setLat] = useState<number | null>(23.0207);
  const [lng, setLng] = useState<number | null>(76.7212);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!bannerFiles.length) {
      setError("कम से कम एक बैनर फ़ोटो चुनें");
      return;
    }
    setUploading(true);
    setUploadProgress({ done: 0, total: bannerFiles.length });

    try {
      const count = ads.data?.length ?? 0;
      let done = 0;

      for (let i = 0; i < bannerFiles.length; i++) {
        const file = bannerFiles[i];
        const compressed = await compressImage(file, {
          maxWidth: 1600,
          maxHeight: 900,
          quality: 0.82,
        });

        const ext = file.name.split(".").pop() || "jpg";
        const path = `ads/${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}.${ext}`;

        const { error: upErr } = await supabase.storage
          .from("ad-banners")
          .upload(path, compressed, {
            contentType: compressed.type || "image/jpeg",
            upsert: false,
          });
        if (upErr) throw upErr;

        const { error: insErr } = await supabase.from("advertisements").insert({
          headline: headline.trim() || null,
          banner_url: path,
          target_url: targetUrl.trim() || null,
          target_audience: targetAudience,
          center_lat: lat,
          center_lng: lng,
          radius_km: radiusKm,
          city_name: cityName.trim() || null,
          sort_order: count + i,
          is_active: true,
        });
        if (insErr) throw insErr;

        done++;
        setUploadProgress({ done, total: bannerFiles.length });
      }

      setBannerFiles([]);
      setHeadline("");
      setTargetUrl("");
      void ads.refetch();
    } catch (err: any) {
      setError(err?.message || "अपलोड नहीं हो सका");
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("क्या आप इस विज्ञापन को हटाना चाहते हैं?")) return;
    await supabase.from("advertisements").delete().eq("id", id);
    void ads.refetch();
  }

  async function handleToggle(id: string, current: boolean) {
    await supabase.from("advertisements").update({ is_active: !current }).eq("id", id);
    void ads.refetch();
  }

  return (
    <section className="admin-card">
      <h2>{t("Ad manager", "विज्ञापन प्रबंधक")}</h2>

      <form onSubmit={handleCreate} className="admin-form">
        <label>
          {t("Banner images (choose many)", "बैनर फ़ोटो (एक या अधिक चुनें)")}
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => setBannerFiles(Array.from(e.target.files || []))}
          />
        </label>

        <div className="grid-2">
          <PlaceInput
            label={t("City / location (search)", "शहर या स्थान (सर्च करें)")}
            placeholder={t("Type city name...", "शहर का नाम लिखें...")}
            onSelect={(p: Place) => {
              setCityName(p.name);
              setLat(p.lat);
              setLng(p.lng);
            }}
          />
          <label>
            {t("Radius km", "दायरा (किमी)")}
            <input
              type="number"
              min={1}
              max={500}
              value={radiusKm}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
            />
          </label>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={locating}
          onClick={async () => {
            setLocating(true);
            try {
              const pos = await currentPosition();
              setLat(pos.lat);
              setLng(pos.lng);
              const name = await reverseGeocode(pos.lat, pos.lng);
              if (name) setCityName(name);
            } catch (err: any) {
              alert(err?.message || "लोकेशन नहीं मिल सकी");
            } finally {
              setLocating(false);
            }
          }}
        >
          <MapPin size={14} />
          {locating ? t("Locating...", "ढूंढ रहे हैं...") : t("Use my current location", "मेरी मौजूदा लोकेशन लें")}
        </Button>

        <div className="grid-2">
          <label>
            {t("Centre latitude", "अक्षांश (Latitude)")}
            <input
              type="number"
              step="any"
              value={lat ?? ""}
              onChange={(e) => setLat(e.target.value ? Number(e.target.value) : null)}
            />
          </label>
          <label>
            {t("Centre longitude", "देशांतर (Longitude)")}
            <input
              type="number"
              step="any"
              value={lng ?? ""}
              onChange={(e) => setLng(e.target.value ? Number(e.target.value) : null)}
            />
          </label>
        </div>

        <label>
          {t("Offer headline (optional)", "ऑफ़र हेडलाइन (वैकल्पिक)")}
          <input
            type="text"
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder={t("e.g. 20% off on Diwali", "उदा. दिवाली स्पेशल 20% छूट")}
          />
        </label>

        <label>
          {t("Target URL / Phone (optional)", "लिंक या फ़ोन नंबर (वैकल्पिक)")}
          <input
            type="text"
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
            placeholder="https://... या tel:98xxxx"
          />
        </label>

        <label>
          {t("Target audience", "किन्हें दिखेगा")}
          <select value={targetAudience} onChange={(e) => setTargetAudience(e.target.value)}>
            <option value="both">{t("Both (Riders & Drivers)", "दोनों (सवारी व ड्राइवर)")}</option>
            <option value="rider">{t("Riders only", "केवल सवारी")}</option>
            <option value="driver">{t("Drivers only", "केवल ड्राइवर")}</option>
          </select>
        </label>

        {error && <p className="form-error">{error}</p>}
        {uploadProgress && (
          <p className="small muted">
            {t("Uploading", "अपलोड हो रहा है")} {uploadProgress.done} / {uploadProgress.total}...
          </p>
        )}

        <Button type="submit" disabled={uploading}>
          {uploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
          {uploading ? t("Uploading...", "अपलोड हो रहा है...") : t("Upload advertisement(s)", "विज्ञापन जोड़ें")}
        </Button>
      </form>

      <div className="admin-ad-list" style={{ marginTop: "2rem" }}>
        <h3>{t("Active advertisements", "मौजूदा विज्ञापन")}</h3>
        {ads.isLoading && <p className="small muted">{t("Loading...", "लोड हो रहा है...")}</p>}
        {ads.data?.map((ad) => (
          <div key={ad.id} className="admin-ad-item">
            {ad.preview && <img src={ad.preview} alt={ad.headline || "Ad banner"} />}
            <div className="admin-ad-meta">
              <strong>{ad.headline || t("Untitled banner", "बिना हेडलाइन")}</strong>
              <span className="small muted">
                {ad.city_name || "All cities"} · {ad.radius_km} km ·{" "}
                {ad.target_audience === "both" ? "सभी" : ad.target_audience === "driver" ? "ड्राइवर" : "सवारी"}
              </span>
            </div>
            <div className="admin-ad-actions">
              <Button
                size="sm"
                variant={ad.is_active ? "outline" : "secondary"}
                onClick={() => handleToggle(ad.id, ad.is_active)}
              >
                {ad.is_active ? t("Pause", "रोकें") : t("Activate", "सक्रिय करें")}
              </Button>
              <Button size="sm" variant="destructive" onClick={() => handleDelete(ad.id)}>
                <Trash2 size={14} />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
