/**
 * ai-chat.js — AI Analyst Panel untuk WebGIS Stunting
 * Menggunakan Anthropic API untuk analisis data dan rekomendasi
 *
 * Dependencies: wilayahData (global dari map.js)
 */

const AIChat = (() => {
    // === State ===
    let isOpen = false;
    let isLoading = false;
    let history = []; // message history untuk multi-turn

    // === DOM References ===
    const refs = () => ({
        overlay:   document.getElementById('ai-overlay'),
        panel:     document.getElementById('ai-panel'),
        messages:  document.getElementById('ai-messages'),
        input:     document.getElementById('ai-input'),
        sendBtn:   document.getElementById('ai-send-btn'),
        dataPill:  document.getElementById('ai-data-pill'),
    });

    // ============================================================
    // TOGGLE PANEL
    // ============================================================
    function toggle() {
        isOpen = !isOpen;
        const r = refs();
        if (isOpen) {
            r.overlay.classList.add('open');
            r.panel.classList.add('open');
            r.input.focus();
            updateDataPill();
        } else {
            r.overlay.classList.remove('open');
            r.panel.classList.remove('open');
        }
    }

    function close() {
        isOpen = false;
        const r = refs();
        r.overlay.classList.remove('open');
        r.panel.classList.remove('open');
    }

    // ============================================================
    // DATA CONTEXT — ringkasan data untuk AI system prompt
    // ============================================================
    function getDataContext() {
        const data = window.wilayahData;
        if (!data || !data.features || data.features.length === 0) {
            return 'Data wilayah belum tersedia. Sampaikan bahwa data peta belum dimuat.';
        }

        const features = data.features;
        const totalBalita = features.reduce((s, f) => s + (f.properties.jml_balita || 0), 0);
        const totalStunt  = features.reduce((s, f) => s + (f.properties.jml_stunt  || 0), 0);
        const prevTotal   = totalBalita > 0 ? ((totalStunt / totalBalita) * 100).toFixed(1) : '0';

        const perWilayah = features.map(f => {
            const p = f.properties;
            return [
                `  • ${p.nama_wil || 'N/A'} (${p.kode_wil || '-'}):`,
                `    - Balita: ${p.jml_balita}, Stunting: ${p.jml_stunt} (${p.prev_stunt}%, ${p.kat_stunt})`,
                `    - Air Bersih: ${p.air_bersih}%, Sanitasi: ${p.sanitasi}%, Jamban: ${p.jamban}%`,
                `    - Bansos: ${p.bansos} KK, Posyandu: ${p.jml_posyan} unit`,
                `    - Skor Kerentanan: ${p.sk_rentan} → ${p.kat_rentan}`,
                `    - Ekonomi: ${p.kat_ekon || 'N/A'}, Sumber: ${p.sumber || 'N/A'}, Tahun: ${p.tahun || 'N/A'}`,
            ].join('\n');
        }).join('\n\n');

        // Rangking kerentanan
        const sorted = [...features].sort((a, b) =>
            (b.properties.sk_rentan || 0) - (a.properties.sk_rentan || 0)
        );
        const topRentan = sorted.slice(0, 3).map((f, i) =>
            `  ${i+1}. ${f.properties.nama_wil} (sk: ${f.properties.sk_rentan}, ${f.properties.kat_rentan})`
        ).join('\n');

        return `
=== DATA STUNTING PEKON KRESNOMULYO BARAT ===
Kecamatan Ambarawa, Kabupaten Pringsewu, Provinsi Lampung

RINGKASAN KESELURUHAN:
- Total wilayah: ${features.length}
- Total balita: ${totalBalita}
- Total kasus stunting: ${totalStunt}
- Prevalensi total: ${prevTotal}%

TOP 3 WILAYAH PALING RENTAN:
${topRentan}

DETAIL PER WILAYAH:
${perWilayah}

CATATAN: Skor Kerentanan = (prev_stunt/100)*0.4 + (bansos/balita)*0.3 + ((100-sanitasi)/100)*0.3
Kategori: Aman (<0.2), Waspada (0.2-0.35), Rentan (0.35-0.5), Sangat Rentan (≥0.5)
`.trim();
    }

    function updateDataPill() {
        const pill = refs().dataPill;
        if (!pill) return;
        const data = window.wilayahData;
        if (data && data.features) {
            pill.textContent = `${data.features.length} wilayah dimuat`;
            pill.style.display = 'inline-block';
        } else {
            pill.textContent = 'Data belum dimuat';
        }
    }

    // ============================================================
    // SEND MESSAGE
    // ============================================================
    async function send() {
        const r = refs();
        const userMsg = r.input.value.trim();
        if (!userMsg || isLoading) return;

        r.input.value = '';
        r.input.disabled = true;
        r.sendBtn.disabled = true;
        isLoading = true;

        // Hapus welcome screen kalau masih ada
        const welcome = r.messages.querySelector('.ai-welcome');
        if (welcome) welcome.remove();

        // Tampilkan pesan user
        appendMessage('user', userMsg);

        // Update history
        history.push({ role: 'user', content: userMsg });

        // Tampilkan loading dots
        const loadingEl = appendLoading();

        try {
            const response = await fetch('https://api.anthropic.com/v1/messages', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model: 'claude-sonnet-4-6',
                    max_tokens: 1000,
                    system: `Kamu adalah AI Analyst untuk WebGIS Stunting Pekon Kresnomulyo Barat. Tugasmu:
1. Menganalisis data stunting yang diberikan secara mendalam
2. Memberikan insight yang konkret, spesifik, dan actionable
3. Menyebut nama wilayah dan angka spesifik dari data
4. Memberikan rekomendasi berbasis evidence
5. Menggunakan Bahasa Indonesia yang profesional namun mudah dipahami
6. Format jawaban dengan rapi: gunakan poin, bold untuk nama wilayah/angka penting

Data saat ini:
${getDataContext()}

Jawab pertanyaan berdasarkan data di atas. Jika ditanya hal di luar data stunting, tetap bantu dengan konteks GIS kesehatan masyarakat.`,
                    messages: history
                })
            });

            if (!response.ok) {
                throw new Error(`API error: ${response.status}`);
            }

            const result = await response.json();
            const reply = result.content[0]?.text || 'Tidak ada respons dari AI.';

            // Update history dengan respons AI
            history.push({ role: 'assistant', content: reply });

            // Hapus loading, tampilkan respons
            loadingEl.remove();
            appendMessage('assistant', reply);

        } catch (err) {
            loadingEl.remove();
            appendMessage('error', `⚠️ Gagal menghubungi AI: ${err.message}. Periksa koneksi internet.`);
            // Hapus pesan user dari history jika gagal agar tidak corrupt
            history.pop();
        }

        isLoading = false;
        r.input.disabled = false;
        r.sendBtn.disabled = false;
        r.input.focus();
    }

    // ============================================================
    // QUICK PROMPT
    // ============================================================
    function quickPrompt(text) {
        const r = refs();
        r.input.value = text;
        send();
    }

    // ============================================================
    // CLEAR CHAT
    // ============================================================
    function clearChat() {
        history = [];
        const r = refs();
        r.messages.innerHTML = buildWelcomeHTML();
    }

    // ============================================================
    // DOM HELPERS
    // ============================================================
    function appendMessage(role, text) {
        const r = refs();
        const el = document.createElement('div');
        el.className = `ai-msg ${role}`;

        const avatar = role === 'user' ? '👤' : (role === 'error' ? '⚠️' : '✨');
        const formattedText = formatMarkdown(text);

        el.innerHTML = `
            <div class="ai-msg-avatar">${avatar}</div>
            <div class="ai-msg-bubble">${formattedText}</div>
        `;

        r.messages.appendChild(el);
        r.messages.scrollTop = r.messages.scrollHeight;
        return el;
    }

    function appendLoading() {
        const r = refs();
        const el = document.createElement('div');
        el.className = 'ai-msg assistant';
        el.innerHTML = `
            <div class="ai-msg-avatar">✨</div>
            <div class="ai-msg-bubble">
                <div class="ai-loading">
                    <span></span><span></span><span></span>
                </div>
            </div>
        `;
        r.messages.appendChild(el);
        r.messages.scrollTop = r.messages.scrollHeight;
        return el;
    }

    // Simple markdown formatter (bold, bullets, line breaks)
    function formatMarkdown(text) {
        return text
            // Bold **text**
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            // Bullet points
            .replace(/^[-•]\s(.+)/gm, '<li>$1</li>')
            .replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>')
            // Numbered list
            .replace(/^\d+\.\s(.+)/gm, '<li>$1</li>')
            // Line breaks
            .replace(/\n\n/g, '</p><p style="margin-top:6px">')
            .replace(/\n/g, '<br>');
    }

    function buildWelcomeHTML() {
        return `
            <div class="ai-welcome">
                <div class="ai-welcome-icon">✨</div>
                <h4>AI Analyst Stunting siap membantu!</h4>
                <p>Tanyakan apapun tentang data stunting di Kresnomulyo Barat — analisis wilayah, faktor risiko, rekomendasi intervensi, atau ringkasan untuk laporan.</p>
            </div>
        `;
    }

    // ============================================================
    // KEYBOARD SHORTCUT
    // ============================================================
    function setupKeyboard() {
        document.addEventListener('keydown', e => {
            // Escape → tutup panel
            if (e.key === 'Escape' && isOpen) close();
        });

        // Enter → kirim
        const inputEl = document.getElementById('ai-input');
        if (inputEl) {
            inputEl.addEventListener('keydown', e => {
                if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    send();
                }
            });
        }
    }

    // ============================================================
    // INIT
    // ============================================================
    function init() {
        setupKeyboard();
        // Overlay click → close
        const overlay = document.getElementById('ai-overlay');
        if (overlay) overlay.addEventListener('click', close);
    }

    // Public API
    return { toggle, close, send, quickPrompt, clearChat, init };
})();

// Init saat DOM ready
document.addEventListener('DOMContentLoaded', () => AIChat.init());
