import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, MapPin, Trash2, Upload, Search, UserCheck, ShieldAlert, AlertTriangle, UserMinus, Headphones, PhoneCall, CheckCircle2, Clock } from "lucide-react";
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

interface FoundUser {
  id: string;
  name: string;
  phone: string;
  isAdmin: boolean;
  isDriver: boolean;
  roles: string[];
}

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

  // यूज़र खोज और रोल प्रबंधन स्टेट्स
  const [adminDeletePhone, setAdminDeletePhone] = useState("");
  const [searchingUser, setSearchingUser] = useState(false);
  const [foundUser, setFoundUser] = useState<FoundUser | null>(null);
  const [adminDeleteBusy, setAdminDeleteBusy] = useState(false);
  const [adminDeleteMsg, setAdminDeleteMsg] = useState("");
  const [confirmAction, setConfirmAction] = useState<"remove_driver" | "delete_entire" | null>(null);

  async function searchUserByPhone() {
    const clean = adminDeletePhone.replace(/\D/g, "");
    if (clean.length < 10) {
      setAdminDeleteMsg(t("Enter 10-digit mobile number.", "कृपया 10 अंकों का मोबाइल नंबर डालें।"));
      setFoundUser(null);
      return;
    }

    setSearchingUser(true);
    setAdminDeleteMsg("");
    setFoundUser(null);
    setConfirmAction(null);

    try {
      // 1. प्रोफ़ाइल से यूज़र खोजना
      const { data: profile, error: pErr } = await supabase
        .from("profiles")
        .select("id, first_name, last_name, phone")
        .or(`phone.eq.${clean},phone.eq.+91${clean}`)
        .maybeSingle();

      if (pErr) throw pErr;

      if (!profile) {
        setAdminDeleteMsg(t("No user found with this mobile number.", "इस मोबाइल नंबर से कोई खाता नहीं मिला।"));
        return;
      }

      // 2. रोल्स जाँचना
      const { data: rolesData } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", profile.id);

      const roles = (rolesData || []).map((r) => r.role);
      const isAdmin = roles.includes("admin");
      const isDriver = roles.includes("driver");

      setFoundUser({
        id: profile.id,
        name: `${profile.first_name || ""} ${profile.last_name || ""}`.trim() || "User",
        phone: profile.phone || clean,
        isAdmin,
        isDriver,
        roles,
      });
    } catch (err: any) {
      setAdminDeleteMsg(err?.message || "खोजने में समस्या आई।");
    } finally {
      setSearchingUser(false);
    }
  }

  async function executeAction(action: "remove_driver" | "delete_entire") {
    if (!foundUser) return;
    if (foundUser.isAdmin) {
      setAdminDeleteMsg("सुरक्षा कारण: एडमिन अकाउंट कभी संशोधित या डिलीट नहीं किया जा सकता।");
      return;
    }

    setAdminDeleteBusy(true);
    setAdminDeleteMsg("");

    try {
      const { data, error } = await (supabase.rpc as any)("admin_manage_user_account", {
        p_mobile: foundUser.phone,
        p_action: action,
      });
      if (error) throw error;

      setAdminDeleteMsg(`सफलता: ${(data as any)?.message || "कार्रवाई सफल रही।"}`);
      setFoundUser(null);
      setAdminDeletePhone("");
      setConfirmAction(null);
    } catch (err: any) {
      setAdminDeleteMsg("त्रुटि: " + (err?.message || "कार्रवाई पूरी नहीं हो सकी।"));
    } finally {
      setAdminDeleteBusy(false);
    }
  }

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
    <>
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

      {/* एडमिन: मोबाइल नंबर द्वारा यूज़र खोजें और रोल / पूरा अकाउंट मैनेज करें */}
      <div className="panel" style={{ marginTop: "2.5rem", border: "2px solid hsl(var(--destructive) / 0.35)", borderRadius: "10px", padding: "1.25rem" }}>
        <h2 style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "hsl(var(--destructive))", margin: "0 0 0.5rem 0" }}>
          <Trash2 size={22} />
          {t("User Account & Role Management", "यूज़र खाता व रोल प्रबंधन (मोबाइल नंबर द्वारा)")}
        </h2>
        <p className="muted small" style={{ marginBottom: "1rem" }}>
          {t(
            "Enter 10-digit mobile number. You can either remove only the Driver role (keeping Rider account intact) or delete the entire account.",
            "मोबाइल नंबर डालें। आप चाहें तो केवल ड्राइवर पद हटा सकते हैं (सवारी चालू रहेगी) या पूरा खाता हमेशा के लिए हटा सकते हैं।"
          )}
        </p>

        {/* 1. मोबाइल नंबर इनपुट और खोज */}
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
          <input
            type="tel"
            placeholder="10 अंकों का मोबाइल नंबर (उदा. 9589293530)"
            maxLength={10}
            value={adminDeletePhone}
            onChange={(e) => {
              setAdminDeletePhone(e.target.value.replace(/\D/g, ""));
              setFoundUser(null);
              setConfirmAction(null);
              setAdminDeleteMsg("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void searchUserByPhone();
              }
            }}
            style={{ padding: "0.6rem 0.85rem", borderRadius: "6px", border: "1px solid #ccc", minWidth: "260px", fontSize: "0.95rem" }}
          />
          <Button type="button" onClick={() => void searchUserByPhone()} disabled={searchingUser || adminDeletePhone.length < 10}>
            {searchingUser ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
            यूज़र खोजें (Verify User)
          </Button>
        </div>

        {/* 2. यूज़र सत्यापन कार्ड */}
        {foundUser && (
          <div style={{ marginTop: "1.25rem", padding: "1.2rem", borderRadius: "8px", background: foundUser.isAdmin ? "#ffeeee" : "hsl(var(--accent) / 0.12)", border: "1px solid hsl(var(--border))" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.6rem" }}>
              {foundUser.isAdmin ? <ShieldAlert size={22} color="red" /> : <UserCheck size={22} color="green" />}
              <strong style={{ fontSize: "1.1rem" }}>खाता सत्यापन (User Details):</strong>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "0.4rem 1.2rem", fontSize: "0.95rem", margin: "0.6rem 0" }}>
              <span className="muted">यूज़र का नाम:</span>
              <strong style={{ fontSize: "1.05rem" }}>{foundUser.name}</strong>
              <span className="muted">मोबाइल नंबर:</span>
              <span>{foundUser.phone}</span>
              <span className="muted">वर्तमान भूमिकाएँ:</span>
              <span style={{ fontWeight: 600 }}>{foundUser.roles.join(", ") || "rider"}</span>
            </div>

            {/* यदि एडमिन है तो ब्लॉक */}
            {foundUser.isAdmin ? (
              <div style={{ marginTop: "0.85rem", padding: "0.6rem 0.85rem", background: "red", color: "white", borderRadius: "6px", fontWeight: 600 }}>
                सुरक्षा लॉक: यह एडमिन खाता है! इसे यहाँ से कभी डिलीट या संशोधित नहीं किया जा सकता।
              </div>
            ) : (
              /* यदि सामान्य यूज़र है तो 2 अलग विकल्प */
              <div style={{ marginTop: "1.25rem", paddingTop: "1rem", borderTop: "1px dashed #ccc" }}>
                {!confirmAction ? (
                  <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
                    {/* विकल्प A: सिर्फ ड्राइवर पद हटाना (यदि यूज़र ड्राइवर है) */}
                    {foundUser.isDriver && (
                      <Button
                        variant="secondary"
                        type="button"
                        onClick={() => setConfirmAction("remove_driver")}
                        style={{ background: "#e07a00", color: "#fff" }}
                      >
                        <UserMinus size={16} />
                        सिर्फ ड्राइवर पद हटाएं (सवारी रखें)
                      </Button>
                    )}

                    {/* विकल्प B: पूरा खाता हटाना */}
                    <Button
                      variant="destructive"
                      type="button"
                      onClick={() => setConfirmAction("delete_entire")}
                    >
                      <Trash2 size={16} />
                      पूरा अकाउंट हमेशा के लिए हटाएं
                    </Button>
                  </div>
                ) : (
                  /* दोहरी पुष्टि (Confirmation Box) */
                  <div style={{ background: "#fff2f2", padding: "1rem", borderRadius: "8px", border: "1px solid red" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "red", fontWeight: 600, marginBottom: "0.75rem" }}>
                      <AlertTriangle size={20} />
                      {confirmAction === "remove_driver"
                        ? `क्या आप वाकई ${foundUser.name} का 'ड्राइवर' पद हटाना चाहते हैं? (सवारी खाता चलता रहेगा)`
                        : `क्या आप वाकई ${foundUser.name} का 'पूरा अकाउंट' हमेशा के लिए हटाना चाहते हैं? यह वापस नहीं आएगा!`}
                    </div>
                    <div style={{ display: "flex", gap: "0.5rem" }}>
                      <Button
                        variant="destructive"
                        type="button"
                        disabled={adminDeleteBusy}
                        onClick={() => void executeAction(confirmAction)}
                      >
                        {adminDeleteBusy ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                        हाँ, पुष्टि करें
                      </Button>
                      <Button
                        variant="outline"
                        type="button"
                        disabled={adminDeleteBusy}
                        onClick={() => setConfirmAction(null)}
                      >
                        रद्द करें (Cancel)
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* परिणाम संदेश */}
        {adminDeleteMsg && (
          <p
            style={{
              marginTop: "1rem",
              padding: "0.75rem 1rem",
              borderRadius: "6px",
              fontWeight: 600,
              background: adminDeleteMsg.startsWith("सफलता") ? "#e6f9e6" : "#fde8e8",
              color: adminDeleteMsg.startsWith("सफलता") ? "#0f6f0f" : "#c51a1a",
              border: `1px solid ${adminDeleteMsg.startsWith("सफलता") ? "#99e599" : "#fca5a5"}`
            }}
          >
            {adminDeleteMsg}
          </p>
        )}
      </div>
    </section>
    <AdminSupportTicketsCard />
    </>
  );
}
/* ========================================================
 * एडमिन: सहायता एवं शिकायत प्रबंधन (Support & Complaints)
 * ======================================================== */
export function AdminSupportTicketsCard() {
  const { t } = useLanguage();
  const [filter, setFilter] = useState<'all' | 'open' | 'in_progress' | 'resolved'>('all');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [notesState, setNotesState] = useState<Record<string, string>>({});

  const tickets = useQuery({
    queryKey: ['admin-support-tickets'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('support_tickets')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    }
  });

  async function updateTicket(id: string, status: string, notes?: string) {
    setUpdatingId(id);
    try {
      const updatePayload: { status: string; updated_at: string; admin_notes?: string } = {
        status,
        updated_at: new Date().toISOString(),
      };
      if (notes !== undefined) updatePayload.admin_notes = notes;

      const { error } = await supabase
        .from('support_tickets')
        .update(updatePayload)
        .eq('id', id);

      if (error) throw error;
      void tickets.refetch();
    } catch (err) {
      alert('अपडेट करने में समस्या आई: ' + (err instanceof Error ? err.message : 'Error'));
    } finally {
      setUpdatingId(null);
    }
  }

  const categoryMap: Record<string, string> = {
    payment: '💳 किराया / पेमेंट समस्या',
    lost_item: '🎒 गाड़ी में सामान छूटा',
    dispute: '🚗 सवारी / ड्राइवर विवाद',
    app_issue: '📱 ऐप में समस्या',
    other: '❓ अन्य पूछताछ',
  };

  const filteredTickets = (tickets.data ?? []).filter(tk => {
    if (filter === 'all') return true;
    return tk.status === filter;
  });

  return (
    <section className="admin-card" style={{ marginTop: '2rem', border: '1px solid #bfdbfe', background: '#f8fafc' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <Headphones size={24} style={{ color: '#2563eb' }} />
          <div>
            <h2 style={{ margin: 0, fontSize: '1.2rem', color: '#1e3a8a' }}>
              {t('Support & Complaints Management', 'सहायता एवं शिकायत प्रबंधन')}
            </h2>
            <p className="muted small" style={{ margin: '0.15rem 0 0' }}>
              {t('Review customer and driver complaints, call them, and mark resolved.', 'सवारियों व ड्राइवरों की शिकायतें देखें, सीधे कॉल करें और हल करें।')}
            </p>
          </div>
        </div>

        {/* फ़िल्टर टैब्स */}
        <div style={{ display: 'flex', gap: '0.35rem' }}>
          {(['all', 'open', 'in_progress', 'resolved'] as const).map(f => (
            <Button
              key={f}
              size="sm"
              variant={filter === f ? 'default' : 'outline'}
              onClick={() => setFilter(f)}
            >
              {f === 'all' && `सभी (${tickets.data?.length ?? 0})`}
              {f === 'open' && `🟡 लंबित (${tickets.data?.filter(x => x.status === 'open').length ?? 0})`}
              {f === 'in_progress' && `🔵 प्रक्रिया में (${tickets.data?.filter(x => x.status === 'in_progress').length ?? 0})`}
              {f === 'resolved' && `🟢 हल हुए (${tickets.data?.filter(x => x.status === 'resolved').length ?? 0})`}
            </Button>
          ))}
        </div>
      </div>

      {tickets.isLoading && <p className="small muted">शिकायतें लोड हो रही हैं…</p>}
      {tickets.isError && <p className="form-error">शिकायतें लोड करने में समस्या आई।</p>}

      {filteredTickets.length === 0 && !tickets.isLoading && (
        <p className="muted" style={{ padding: '1.5rem', textAlign: 'center', background: '#fff', borderRadius: '8px' }}>
          इस फ़िल्टर में कोई शिकायत नहीं है।
        </p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {filteredTickets.map(tk => {
          const isBusy = updatingId === tk.id;
          const currentNotes = notesState[tk.id] !== undefined ? notesState[tk.id] : (tk.admin_notes ?? '');

          return (
            <div
              key={tk.id}
              style={{
                background: '#fff',
                borderRadius: '8px',
                padding: '1rem 1.25rem',
                border: `1px solid ${tk.status === 'resolved' ? '#bbf7d0' : tk.status === 'in_progress' ? '#bfdbfe' : '#fde047'}`,
                boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <span style={{
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    background: '#f1f5f9',
                    color: '#334155',
                    marginRight: '0.5rem'
                  }}>
                    {categoryMap[tk.category] || tk.category}
                  </span>
                  <span style={{
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    background: tk.role === 'driver' ? '#ffedd5' : '#e0e7ff',
                    color: tk.role === 'driver' ? '#9a3412' : '#3730a3',
                  }}>
                    {tk.role === 'driver' ? '🛺 ड्राइवर' : '🚶 सवारी'}
                  </span>
                  <h3 style={{ margin: '0.4rem 0 0.2rem', fontSize: '1.05rem', color: '#0f172a' }}>
                    {tk.subject}
                  </h3>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <a
                    href={`tel:${tk.phone}`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      background: '#16a34a',
                      color: '#fff',
                      padding: '4px 10px',
                      borderRadius: '6px',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      textDecoration: 'none'
                    }}
                  >
                    <PhoneCall size={14} />
                    कॉल करें ({tk.phone})
                  </a>
                  <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    {new Date(tk.created_at).toLocaleString('hi-IN')}
                  </span>
                </div>
              </div>

              {/* यूज़र का विवरण व समस्या */}
              <div style={{ margin: '0.6rem 0', background: '#f8fafc', padding: '0.75rem', borderRadius: '6px' }}>
                <div style={{ fontSize: '0.85rem', color: '#475569', marginBottom: '0.35rem' }}>
                  <strong>नाम:</strong> {tk.user_name || 'अज्ञात'} | <strong>मोबाइल:</strong> {tk.phone}
                </div>
                <p style={{ margin: 0, fontSize: '0.9rem', color: '#1e293b', whiteSpace: 'pre-wrap' }}>
                  {tk.description}
                </p>
              </div>

              {/* एडमिन समाधान इनपुट व ऐक्शन बटन */}
              <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    placeholder="एडमिन समाधान नोट लिखें (उदा. पैसे वापस कर दिए गए या सामान ड्राइवर से दिलवा दिया)..."
                    value={currentNotes}
                    onChange={e => setNotesState({ ...notesState, [tk.id]: e.target.value })}
                    style={{
                      flex: 1,
                      minWidth: '240px',
                      padding: '0.4rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem'
                    }}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isBusy}
                    onClick={() => updateTicket(tk.id, tk.status, currentNotes)}
                  >
                    नोट सेव करें
                  </Button>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b' }}>स्थिति बदलें:</span>
                  <Button
                    size="sm"
                    variant={tk.status === 'open' ? 'secondary' : 'ghost'}
                    disabled={isBusy}
                    onClick={() => updateTicket(tk.id, 'open', currentNotes)}
                  >
                    🟡 लंबित (Open)
                  </Button>
                  <Button
                    size="sm"
                    variant={tk.status === 'in_progress' ? 'secondary' : 'ghost'}
                    disabled={isBusy}
                    onClick={() => updateTicket(tk.id, 'in_progress', currentNotes)}
                  >
                    🔵 प्रक्रिया में
                  </Button>
                  <Button
                    size="sm"
                    variant={tk.status === 'resolved' ? 'default' : 'outline'}
                    disabled={isBusy}
                    style={tk.status === 'resolved' ? { background: '#16a34a', color: '#fff' } : { borderColor: '#16a34a', color: '#16a34a' }}
                    onClick={() => updateTicket(tk.id, 'resolved', currentNotes)}
                  >
                    <CheckCircle2 size={14} style={{ marginRight: '4px' }} />
                    🟢 हल हुआ (Mark Resolved)
                  </Button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
