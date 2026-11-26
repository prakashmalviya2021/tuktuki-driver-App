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
        })),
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
    details: "",
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const [adminDeletePhone, setAdminDeletePhone] = useState("");
  const [adminDeleteBusy, setAdminDeleteBusy] = useState(false);
  const [adminDeleteMsg, setAdminDeleteMsg] = useState("");

  async function upload() {
    if (!files?.length && !f.headline.trim()) return;
    setBusy(true);
    setMsg("");
    try {
      if (files?.length) {
        for (const file of Array.from(files)) {
          const path = `${crypto.randomUUID()}-${file.name.replace(/[^\w.]/g, "_")}`;
          const up = await supabase.storage.from("ad-banners").upload(path, await compressImage(file, 1280));
          if (up.error) throw up.error;
          const { error } = await supabase.from("advertisements").insert({
            banner_url: path,
            destination_link: f.link || null,
            target_app: f.target,
            headline: f.headline || null,
            details: f.details || null,
            status: "active",
            target_city: f.city,
            target_latitude: Number(f.lat),
            target_longitude: Number(f.lng),
            target_radius_km: Number(f.radius) || 50,
          });
          if (error) throw error;
        }
        setMsg(t(`${files.length} ad(s) added.`, `${files.length} विज्ञापन जोड़े गए।`));
        setFiles(null);
      } else {
        const { error } = await supabase.from("advertisements").insert({
          banner_url: "text",
          destination_link: f.link || null,
          target_app: f.target,
          headline: f.headline.trim(),
          details: f.details.trim() || null,
          status: "active",
          target_city: f.city,
          target_latitude: Number(f.lat),
          target_longitude: Number(f.lng),
          target_radius_km: Number(f.radius) || 50,
        });
        if (error) throw error;
        setMsg(t("Text ad added successfully.", "टेक्स्ट विज्ञापन सफलतापूर्वक जोड़ा गया।"));
      }
      setF((prev) => ({ ...prev, headline: "", details: "", link: "" }));
      void ads.refetch();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(id: number, status: string | null) {
    await supabase
      .from("advertisements")
      .update({ status: status === "active" ? "paused" : "active" })
      .eq("id", id);
    void ads.refetch();
  }

  async function remove(id: number, path: string) {
    if (!confirm(t("Delete this ad?", "यह विज्ञापन हटाएँ?"))) return;
    if (!/^https?:/.test(path)) await supabase.storage.from("ad-banners").remove([path]);
    await supabase.from("advertisements").delete().eq("id", id);
    void ads.refetch();
  }

  function selectLocation(place: Place) {
    setF((previous) => ({
      ...previous,
      city: place.label.split(",")[0] ?? place.label,
      lat: place.pos[0].toFixed(5),
      lng: place.pos[1].toFixed(5),
    }));
  }

  async function locateCity() {
    setLocating(true);
    try {
      const position = await currentPosition();
      const label = await reverseGeocode(position);
      setF((previous) => ({
        ...previous,
        city: label.split(",")[0] ?? label,
        lat: position[0].toFixed(5),
        lng: position[1].toFixed(5),
      }));
    } catch {
      setMsg(t("Allow location (GPS).", "लोकेशन (GPS) की अनुमति दें।"));
    } finally {
      setLocating(false);
    }
  }

  const inp = (k: keyof typeof f, l: string, type = "text") => (
    <label className="field">
      <span>{l}</span>
      <input type={type} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </label>
  );

  return (
    <section className="app-page">
      <h1>{t("Ad manager", "विज्ञापन प्रबंधन")}</h1>
      <div className="panel">
        <label className="field">
          <span>{t("Banner images (choose many)", "बैनर फ़ोटो (कई चुनें)")}</span>
          <input type="file" accept="image/*" multiple onChange={(e) => setFiles(e.target.files)} />
        </label>
        <div className="form-grid">
          <PlaceInput
            icon={<MapPin size={14} />}
            label={t("City / location (search)", "शहर / जगह (खोजें)")}
            placeholder={t("Type city name e.g. Ashta", "शहर का नाम लिखें जैसे आष्टा")}
            value={f.city}
            onText={(v) => setF((s) => ({ ...s, city: v }))}
            onSelect={selectLocation}
            onLocate={locateCity}
            locating={locating}
            locateLabel={t("Use my current location", "मेरी लोकेशन लें")}
          />
          {inp("radius", t("Radius km", "दूरी km"), "number")}
          {inp("lat", t("Centre latitude", "अक्षांश"), "number")}
          {inp("lng", t("Centre longitude", "देशांतर"), "number")}
        </div>
        {inp("headline", t("Offer headline (optional)", "ऑफ़र शीर्षक (वैकल्पिक)"))}
        {inp("details", t("Offer details (optional)", "ऑफ़र विवरण (वैकल्पिक)"))}
        {inp("link", t("Link (optional)", "लिंक (वैकल्पिक)"), "url")}
        <label className="field">
          <span>{t("Show in", "कहाँ दिखाएँ")}</span>
          <select value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })}>
            <option value="both">{t("Rider & driver", "राइडर और ड्राइवर")}</option>
            <option value="rider">{t("Rider", "राइडर")}</option>
            <option value="driver">{t("Driver", "ड्राइवर")}</option>
          </select>
        </label>
        <Button disabled={(!files?.length && !f.headline.trim()) || busy} onClick={upload}>
          {busy ? <Loader2 className="animate-spin" /> : <Upload />}
          {files?.length ? t("Upload ads", "विज्ञापन अपलोड करें") : t("Publish Text Ad", "टेक्स्ट विज्ञापन प्रकाशित करें")}
        </Button>
        {msg && <p className="form-note">{msg}</p>}
      </div>
      <h2>
        {t("All ads", "सभी विज्ञापन")} ({ads.data?.length ?? 0})
      </h2>
      <div className="ad-grid">
        {ads.data?.map((a) => (
          <div key={a.id} className="panel">
            {a.preview && <img src={a.preview} alt="" className="ad-thumb" />}
            {a.headline && <strong>{a.headline}</strong>}
            {a.details && <span>{a.details}</span>}
            <span className="muted">
              {a.target_city ?? "—"} · {a.target_radius_km} km · {a.target_app}
            </span>
            <div className="pay-row">
              <Button
                size="sm"
                variant={a.status === "active" ? "default" : "outline"}
                onClick={() => toggle(a.id, a.status)}
              >
                {a.status === "active" ? t("Active", "चालू") : t("Paused", "रुका")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => remove(a.id, a.banner_url)}
                aria-label="Delete"
              >
                <Trash2 />
              </Button>
            </div>
          </div>
        ))}
      </div>

      {/* एडमिन: मोबाइल नंबर द्वारा अकाउंट डिलीट करने का टूल */}
      <div className="panel" style={{ marginTop: "2rem", border: "1px solid hsl(var(--destructive) / 0.4)" }}>
        <h2 style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "hsl(var(--destructive))" }}>
          <Trash2 size={20} />
          {t("Delete User Account (By Mobile)", "यूज़र अकाउंट डिलीट करें (मोबाइल नंबर द्वारा)")}
        </h2>
        <p className="muted small">
          {t(
            "Enter any 10-digit mobile number to permanently delete that user, their documents and entire account.",
            "किसी भी यूज़र का 10 अंकों का मोबाइल नंबर डालें। उसका अकाउंट, दस्तावेज़ और डेटा हमेशा के लिए हट जाएगा।",
          )}
        </p>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!adminDeletePhone || adminDeletePhone.length < 10) {
              setAdminDeleteMsg("कृपया 10 अंकों का मोबाइल नंबर डालें।");
              return;
            }
            if (!window.confirm(`क्या आप वाकई मोबाइल ${adminDeletePhone} का अकाउंट हमेशा के लिए डिलीट करना चाहते हैं?`)) return;
            setAdminDeleteBusy(true);
            setAdminDeleteMsg("");
            try {
              const { data, error } = await (supabase.rpc as any)("admin_delete_account_by_mobile", {
                p_mobile: adminDeletePhone,
              });
              if (error) throw error;
              setAdminDeleteMsg(`सफलतापूर्वक डिलीट हुआ: ${(data as any)?.user_name || ""} (${adminDeletePhone})`);
              setAdminDeletePhone("");
            } catch (err: any) {
              setAdminDeleteMsg("त्रुटि: " + (err?.message || "अकाउंट डिलीट नहीं हो सका।"));
            } finally {
              setAdminDeleteBusy(false);
            }
          }}
          style={{ display: "flex", gap: "0.5rem", marginTop: "1rem", flexWrap: "wrap" }}
        >
          <input
            type="tel"
            placeholder="10 अंकों का मोबाइल नंबर"
            maxLength={10}
            value={adminDeletePhone}
            onChange={(e) => setAdminDeletePhone(e.target.value.replace(/\D/g, ""))}
            style={{ padding: "0.5rem 0.75rem", borderRadius: "6px", border: "1px solid #ccc", minWidth: "220px" }}
          />
          <Button variant="destructive" type="submit" disabled={adminDeleteBusy}>
            {adminDeleteBusy ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
            अकाउंट हमेशा के लिए हटाएं
          </Button>
        </form>
        {adminDeleteMsg && (
          <p
            style={{
              marginTop: "0.5rem",
              fontWeight: 600,
              color: adminDeleteMsg.startsWith("सफलतापूर्वक") ? "green" : "red",
            }}
          >
            {adminDeleteMsg}
          </p>
        )}
      </div>
    </section>
  );
}
