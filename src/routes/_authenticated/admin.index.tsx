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

  const [files, setFiles] = useState<FileList | null>(null);
  const [f, setF] = useState({
    city: "Ashta",
    lat: "23.0207",
    lng: "76.7212",
    radius: "50",
    link: "",
    target: "both",
    headline: "",
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function upload() {
    if (!files?.length) {
      setMsg("कृपया कम से कम एक बैनर फ़ोटो चुनें।");
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      const fileList = Array.from(files);
      const count = ads.data?.length ?? 0;

      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        const compressed = await compressImage(file, {
          maxWidth: 1600,
          maxHeight: 900,
          quality: 0.82,
        });

        const ext = file.name.split(".").pop() || "jpg";
        const path = `ads/${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}.${ext}`;

        const up = await supabase.storage.from("ad-banners").upload(path, compressed, {
          contentType: compressed.type || "image/jpeg",
          upsert: false,
        });
        if (up.error) throw up.error;

        const { error: insErr } = await supabase.from("advertisements").insert({
          headline: f.headline.trim() || null,
          banner_url: path,
          target_url: f.link.trim() || null,
          target_audience: f.target,
          center_lat: Number(f.lat) || 23.0207,
          center_lng: Number(f.lng) || 76.7212,
          radius_km: Number(f.radius) || 50,
          city_name: f.city.trim() || null,
          sort_order: count + i,
          is_active: true,
        });
        if (insErr) throw insErr;
      }

      setMsg(t(`${fileList.length} ad(s) added successfully.`, `${fileList.length} विज्ञापन सफलतापूर्वक जोड़े गए।`));
      setFiles(null);
      setF((prev) => ({ ...prev, headline: "", link: "" }));
      void ads.refetch();
    } catch (e: any) {
      setMsg(e?.message || "अपलोड नहीं हो सका");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggle(id: string, current: boolean) {
    await supabase.from("advertisements").update({ is_active: !current }).eq("id", id);
    void ads.refetch();
  }

  async function handleDelete(id: string) {
    if (!confirm(t("Delete this ad?", "क्या आप इस विज्ञापन को हटाना चाहते हैं?"))) return;
    await supabase.from("advertisements").delete().eq("id", id);
    void ads.refetch();
  }

   function selectLocation(place: Place) {
    setF((prev) => ({
      ...prev,
      city: place.label.split(",")[0] ?? place.label,
      lat: place.pos[0].toFixed(5),
      lng: place.pos[1].toFixed(5),
    }));
  }
  async function locateCity() {
    setLocating(true);
    try {
      const pos = await currentPosition();
      const name = await reverseGeocode(pos.lat, pos.lng);
      setF((prev) => ({
        ...prev,
        city: name ? (name.split(",")[0] ?? name) : prev.city,
        lat: pos.lat.toFixed(5),
        lng: pos.lng.toFixed(5),
      }));
    } catch (err: any) {
      alert(err?.message || "लोकेशन नहीं मिल सकी");
    } finally {
      setLocating(false);
    }
  }

  return (
    <section className="app-page">
      <h1>{t("Ad manager", "विज्ञापन प्रबंधक")}</h1>

      <div className="panel">
        <label className="field">
          <span>{t("Banner images (choose many)", "बैनर फ़ोटो (एक या कई चुनें)")}</span>
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => setFiles(e.target.files)}
          />
        </label>

        <div className="form-grid">
                    <PlaceInput
            icon={<MapPin size={16} />}
            label={t("City / location (search)", "शहर या स्थान (सर्च करें)")}
            placeholder={t("Type city name...", "शहर का नाम लिखें...")}
            value={f.city}
            onText={(val) => setF((prev) => ({ ...prev, city: val }))}
            onSelect={selectLocation}
          />
          <label className="field">
            <span>{t("Radius km", "दायरा (किमी)")}</span>
            <input
              type="number"
              min={1}
              max={500}
              value={f.radius}
              onChange={(e) => setF({ ...f, radius: e.target.value })}
            />
          </label>
        </div>

        <div style={{ margin: "0.25rem 0" }}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={locating}
            onClick={() => void locateCity()}
          >
            <MapPin size={14} />
            {locating ? t("Locating...", "ढूंढ रहे हैं...") : t("Use my current location", "मेरी मौजूदा लोकेशन लें")}
          </Button>
        </div>

        <div className="form-grid">
          <label className="field">
            <span>{t("Centre latitude", "अक्षांश (Latitude)")}</span>
            <input
              type="number"
              step="any"
              value={f.lat}
              onChange={(e) => setF({ ...f, lat: e.target.value })}
            />
          </label>
          <label className="field">
            <span>{t("Centre longitude", "देशांतर (Longitude)")}</span>
            <input
              type="number"
              step="any"
              value={f.lng}
              onChange={(e) => setF({ ...f, lng: e.target.value })}
            />
          </label>
        </div>

        <label className="field">
          <span>{t("Offer headline (optional)", "ऑफ़र हेडलाइन (वैकल्पिक)")}</span>
          <input
            type="text"
            value={f.headline}
            onChange={(e) => setF({ ...f, headline: e.target.value })}
            placeholder={t("e.g. 20% off on Diwali", "उदा. दिवाली स्पेशल 20% छूट")}
          />
        </label>

        <label className="field">
          <span>{t("Target URL / Phone (optional)", "लिंक या फ़ोन नंबर (वैकल्पिक)")}</span>
          <input
            type="text"
            value={f.link}
            onChange={(e) => setF({ ...f, link: e.target.value })}
            placeholder="https://... या tel:98xxxx"
          />
        </label>

        <label className="field">
          <span>{t("Target audience", "किन्हें दिखेगा")}</span>
          <select value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })}>
            <option value="both">{t("Both (Riders & Drivers)", "दोनों (सवारी व ड्राइवर)")}</option>
            <option value="rider">{t("Riders only", "केवल सवारी")}</option>
            <option value="driver">{t("Drivers only", "केवल ड्राइवर")}</option>
          </select>
        </label>

        <Button disabled={!files?.length || busy} onClick={() => void upload()}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
          {busy ? t("Uploading...", "अपलोड हो रहा है...") : t("Upload advertisement(s)", "विज्ञापन जोड़ें")}
        </Button>

        {msg && <p className="form-note">{msg}</p>}
      </div>

      <h2 style={{ marginTop: "2rem" }}>
        {t("Active advertisements", "मौजूदा विज्ञापन")} ({ads.data?.length ?? 0})
      </h2>

      {ads.isLoading && <p className="small muted">{t("Loading...", "लोड हो रहा है...")}</p>}

      <div className="ad-grid">
        {ads.data?.map((ad) => (
          <div key={ad.id} className="panel" style={{ padding: "0.75rem" }}>
            {ad.preview && <img src={ad.preview} alt="" className="ad-thumb" />}
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              <strong>{ad.headline || t("Untitled banner", "बिना हेडलाइन")}</strong>
              <span className="muted small">
                {ad.city_name || "All cities"} · {ad.radius_km} km ·{" "}
                {ad.target_audience === "both" ? "सभी" : ad.target_audience === "driver" ? "ड्राइवर" : "सवारी"}
              </span>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "auto", paddingTop: "0.5rem" }}>
              <Button
                size="sm"
                variant={ad.is_active ? "default" : "outline"}
                onClick={() => void handleToggle(ad.id, ad.is_active)}
              >
                {ad.is_active ? t("Active", "चालू") : t("Paused", "रुका")}
              </Button>
              <Button size="sm" variant="destructive" onClick={() => void handleDelete(ad.id)}>
                <Trash2 size={14} />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
