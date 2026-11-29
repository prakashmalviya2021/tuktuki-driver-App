import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ZoomIn, ZoomOut, RotateCcw, Check, X, Move } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/components/language';

export const Route = createFileRoute('/_authenticated/admin/documents')({
  head: () => ({
    meta: [
      { title: 'Document Review | Tuktuki' },
      { name: 'description', content: 'Review Tuktuki driver vehicle documents.' },
      { property: 'og:title', content: 'Document Review | Tuktuki' },
      { property: 'og:description', content: 'Review Tuktuki driver vehicle documents.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: DocsAdmin,
});

const reasons = [
  'Blurry photo',
  'Document expired',
  'Details do not match',
  'Tampered / edited document',
  'Wrong document uploaded',
];

function DocsAdmin() {
  const { t } = useLanguage();
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');

  const q = useQuery({
    queryKey: ['admin-docs', filter],
    queryFn: async () => {
      let r = supabase.from('driver_documents').select('*').order('created_at');
      if (filter === 'pending') r = r.eq('status', 'pending');
      const { data, error } = await r;
      if (error) throw error;
      const ids = [...new Set(data.map((d) => d.driver_id))];
      const [{ data: ps }, { data: dps }] = await Promise.all([
        supabase
          .from('profiles')
          .select('id,first_name,last_name,phone')
          .in('id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']),
        supabase
          .from('driver_profiles')
          .select('user_id,vehicle_number,vehicle_category,custom_fields,is_verified')
          .in('user_id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']),
      ]);
      return data.map((d) => ({
        ...d,
        p: ps?.find((p) => p.id === d.driver_id),
        dp: dps?.find((x) => x.user_id === d.driver_id),
      }));
    },
  });

  const [sel, setSel] = useState<string | null>(null);
  const doc = q.data?.find((d) => d.id === sel) ?? q.data?.[0];

  const [url, setUrl] = useState<string | null>(null);
  const [selectedSide, setSelectedSide] = useState<'front' | 'back'>('front');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, startPanX: 0, startPanY: 0 });
  const canvasRef = useRef<HTMLDivElement>(null);

  const [num, setNum] = useState('');
  const [exp, setExp] = useState('');
  const [plate, setPlate] = useState(false);
  const [reason, setReason] = useState<string>('Blurry photo');
  const [msg, setMsg] = useState('');

  // नया डॉक्यूमेंट चुनने पर सब कुछ रीसेट करें और फ़ोटो लोड करें (Front / Back)
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setUrl(null);
    setSelectedSide('front');
    setNum(doc?.document_number ?? '');
    setExp(doc?.expiry_date ?? '');
    setPlate(Boolean((doc?.dp?.custom_fields as Record<string, unknown> | undefined)?.['yellow_plate_verified']));

    if (doc?.file_url) {
      const parts = doc.file_url.split('|');
      const targetPath = selectedSide === 'back' && parts[1] ? parts[1] : parts[0];
      if (targetPath) {
        void supabase.storage
          .from('driver-documents')
          .createSignedUrl(targetPath, 600)
          .then((r) => setUrl(r.data?.signedUrl ?? null));
      }
    }
  }, [doc?.id, selectedSide]);

  // माउस स्क्रोलर से ज़ूम इन / ज़ूम आउट
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.15 : 0.87;
      setZoom((z) => Math.min(6, Math.max(0.4, Number((z * zoomFactor).toFixed(2)))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // लेफ्ट माउस बटन से ड्रैग शुरू
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
    };
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {}
  };

  // माउस हिलाने पर फ़ोटो ड्रैग
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setPan({
      x: Math.round(dragStartRef.current.startPanX + dx),
      y: Math.round(dragStartRef.current.startPanY + dy),
    });
  };

  // माउस बटन छोड़ने पर ड्रैग बंद
  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsDragging(false);
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}
  };

  async function decide(ok: boolean) {
    if (!doc) return;
    setMsg('');
    const { error } = await supabase
      .from('driver_documents')
      .update({
        status: ok ? 'approved' : 'rejected',
        rejection_reason: ok ? null : reason,
        document_number: num || null,
        expiry_date: exp || null,
      })
      .eq('id', doc.id);
    if (error) {
      setMsg(error.message);
      return;
    }

    if (doc.document_type === 'RC' && doc.dp) {
      await supabase
        .from('driver_profiles')
        .update({
          custom_fields: {
            ...(doc.dp.custom_fields as Record<string, unknown>),
            yellow_plate_verified: plate,
          },
        })
        .eq('user_id', doc.driver_id);
    }

    const { data: all } = await supabase
      .from('driver_documents')
      .select('status')
      .eq('driver_id', doc.driver_id);
    const verified = !!all?.length && all.every((d) => d.status === 'approved');
    await supabase
      .from('driver_profiles')
      .update({ is_verified: verified })
      .eq('user_id', doc.driver_id);

    setMsg(
      ok
        ? verified
          ? t('Approved. All documents done — driver verified.', 'स्वीकृत। सभी दस्तावेज़ पूरे — ड्राइवर सत्यापित।')
          : t('Approved.', 'स्वीकृत।')
        : t('Rejected.', 'अस्वीकृत।')
    );
    setSel(null);
    void q.refetch();
  }

  return (
    <section className="app-page wide">
      <div className="section-row">
        <h1>{t('Document review', 'दस्तावेज़ जाँच')}</h1>
        <div className="pay-row">
          <Button
            size="sm"
            variant={filter === 'pending' ? 'default' : 'outline'}
            onClick={() => setFilter('pending')}
          >
            {t('Pending', 'बाकी')}
          </Button>
          <Button
            size="sm"
            variant={filter === 'all' ? 'default' : 'outline'}
            onClick={() => setFilter('all')}
          >
            {t('All', 'सभी')}
          </Button>
        </div>
      </div>
      {msg && <p className="form-note">{msg}</p>}

      <div className="doc-queue">
        {q.data?.map((d) => (
          <button
            key={d.id}
            type="button"
            className={'chip' + (doc?.id === d.id ? ' selected' : '')}
            onClick={() => setSel(d.id)}
          >
            {d.p ? `${d.p.first_name} ${d.p.last_name}` : 'Driver'} · {d.document_type} · {d.status}
          </button>
        ))}
      </div>

      {!doc ? (
        <p className="muted">{t('No documents to review.', 'जाँच के लिए कोई दस्तावेज़ नहीं।')}</p>
      ) : (
        <div className="split-review">
          <div className="doc-viewer">
            <div className="zoom-bar">
              <Button
                size="sm"
                variant="outline"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.25).toFixed(2))))}
              >
                <ZoomOut className="h-4 w-4" />
              </Button>
              <span style={{ minWidth: '46px', textAlign: 'center', fontWeight: 600 }}>
                {Math.round(zoom * 100)}%
              </span>
              <Button
                size="sm"
                variant="outline"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(6, Number((z + 0.25).toFixed(2))))}
              >
                <ZoomIn className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                title={t('Reset view', 'रीसेट करें')}
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
              >
                <RotateCcw className="h-4 w-4" />
              </Button>
              <span
                style={{
                  fontSize: '11px',
                  color: 'var(--muted-foreground)',
                  marginLeft: 'auto',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <Move className="h-3 w-3" />
                <span>{t('Scroll to zoom • Click & drag', 'माउस स्क्रोलर से ज़ूम • क्लिक & ड्रैग')}</span>
              </span>
            </div>

            {/* Front व Backside फ़ोटो बदलने के बटन */}
            {doc?.file_url && doc.file_url.includes('|') && (
              <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
                <Button
                  size="sm"
                  variant={selectedSide === 'front' ? 'default' : 'outline'}
                  onClick={() => setSelectedSide('front')}
                >
                  📄 सामने का फ़ोटो (Front)
                </Button>
                <Button
                  size="sm"
                  variant={selectedSide === 'back' ? 'default' : 'outline'}
                  onClick={() => setSelectedSide('back')}
                >
                  📄 पीछे का फ़ोटो (Backside)
                </Button>
              </div>
            )}

            <div
              ref={canvasRef}
              className="doc-canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{
                position: 'relative',
                overflow: 'hidden',
                cursor: isDragging ? 'grabbing' : 'grab',
                userSelect: 'none',
                touchAction: 'none',
              }}
            >
              {url ? (
                <img
                  src={url}
                  alt={doc.document_type}
                  draggable={false}
                  style={{
                    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                    transformOrigin: 'center center',
                    transition: isDragging ? 'none' : 'transform 0.1s ease-out',
                    pointerEvents: 'none',
                    maxHeight: '100%',
                    maxWidth: '100%',
                    objectFit: 'contain',
                  }}
                />
              ) : (
                <p className="muted">
                  {doc.file_url ? t('Loading…', 'लोड हो रहा है…') : t('No file uploaded', 'कोई फ़ाइल नहीं')}
                </p>
              )}
            </div>
          </div>

          <div className="panel">
            <strong>{doc.document_type}</strong>
            <span className="muted">
              {doc.p ? `${doc.p.first_name} ${doc.p.last_name} · ${doc.p.phone}` : ''}
              {doc.dp?.vehicle_number ? ` · ${doc.dp.vehicle_number}` : ''}
            </span>

            {doc.document_type === 'RC' && (
              <label className="check-line" style={{ marginTop: '0.5rem' }}>
                <input
                  type="checkbox"
                  checked={plate}
                  onChange={(e) => setPlate(e.target.checked)}
                />
                <span>{t('Commercial yellow plate verified', 'कमर्शियल पीली नंबर प्लेट जाँची गई')}</span>
              </label>
            )}

            <div className="field" style={{ marginTop: '0.75rem' }}>
              <label>{t('Document number', 'दस्तावेज़ संख्या')}</label>
              <input
                type="text"
                value={num}
                onChange={(e) => setNum(e.target.value)}
                placeholder="DL / RC / Aadhaar number"
              />
            </div>

            <div className="field">
              <label>{t('Expiry date', 'वैधता समाप्ति')}</label>
              <input
                type="date"
                value={exp}
                onChange={(e) => setExp(e.target.value)}
              />
            </div>

            <div className="field">
              <label>{t('Rejection reason (if rejecting)', 'अस्वीकृति का कारण (यदि रद्द कर रहे हों)')}</label>
              <select value={reason} onChange={(e) => setReason(e.target.value)}>
                {reasons.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="action-row" style={{ marginTop: '1rem', display: 'flex', gap: '8px' }}>
              <Button
                variant="destructive"
                onClick={() => void decide(false)}
                style={{ flex: 1 }}
              >
                <X className="h-4 w-4 mr-1" />
                {t('Reject', 'रद्द करें')}
              </Button>
              <Button
                onClick={() => void decide(true)}
                style={{ flex: 1 }}
              >
                <Check className="h-4 w-4 mr-1" />
                {t('Approve', 'मंजूर करें')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
