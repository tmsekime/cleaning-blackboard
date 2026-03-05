document.addEventListener('DOMContentLoaded', () => {
    const video = document.getElementById('camera-stream');
    const canvas = document.getElementById('capture-canvas');
    const blackboardWrapper = document.getElementById('blackboard-wrapper');
    const blackboard = document.getElementById('blackboard');
    const btnCapture = document.getElementById('btn-capture');
    const btnToggleCamera = document.getElementById('btn-toggle-camera');
    const btnToggleFullscreen = document.getElementById('btn-toggle-fullscreen');
    const zoomInput = document.getElementById('camera-zoom');
    const toast = document.getElementById('toast');
    const resizeHandle = blackboard.querySelector('.resize-handle');
    const fileWarning = document.getElementById('file-warning');

    if (window.location.protocol === 'file:') {
        fileWarning.style.display = 'block';
    }

    let currentStream = null;
    let useFrontCamera = false;

    // --- Camera Logic ---
    async function startCamera() {
        if (currentStream) {
            currentStream.getTracks().forEach(track => track.stop());
        }

        const constraints = {
            video: {
                facingMode: useFrontCamera ? "user" : "environment",
                width: { ideal: 4096 }, // 高解像度を優先
                height: { ideal: 2160 }
            }
        };

        try {
            currentStream = await navigator.mediaDevices.getUserMedia(constraints);
            video.srcObject = currentStream;
        } catch (err) {
            console.error("Camera error:", err);
            alert("カメラへのアクセスに失敗しました。");
        }
    }

    btnToggleCamera.addEventListener('click', () => {
        useFrontCamera = !useFrontCamera;
        startCamera();
    });

    btnToggleFullscreen.addEventListener('click', () => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(err => {
                alert(`Error: ${err.message}`);
            });
            btnToggleFullscreen.textContent = "戻る";
        } else {
            document.exitFullscreen();
            btnToggleFullscreen.textContent = "全画面";
        }
    });

    zoomInput.addEventListener('input', () => {
        const zoom = zoomInput.value;
        video.style.transform = `scale(${zoom})`;
    });

    // --- Draggable Logic ---
    let isDragging = false;
    let offset = { x: 0, y: 0 };

    blackboardWrapper.addEventListener('pointerdown', (e) => {
        if (e.target === resizeHandle) return; // リサイズ中はドラッグしない
        isDragging = true;
        const rect = blackboardWrapper.getBoundingClientRect();
        offset.x = e.clientX - rect.left;
        offset.y = e.clientY - rect.top;
        blackboardWrapper.setPointerCapture(e.pointerId);
    });

    blackboardWrapper.addEventListener('pointermove', (e) => {
        if (!isDragging) return;
        const x = e.clientX - offset.x;
        const y = e.clientY - offset.y;
        blackboardWrapper.style.left = `${x}px`;
        blackboardWrapper.style.top = `${y}px`;
    });

    blackboardWrapper.addEventListener('pointerup', (e) => {
        isDragging = false;
        blackboardWrapper.releasePointerCapture(e.pointerId);
    });

    // --- Resize Logic ---
    let isResizing = false;
    let startSize = { w: 0, h: 0 };
    let startPos = { x: 0, y: 0 };

    resizeHandle.addEventListener('pointerdown', (e) => {
        isResizing = true;
        startSize.w = blackboard.offsetWidth;
        startSize.h = blackboard.offsetHeight;
        startPos.x = e.clientX;
        startPos.y = e.clientY;
        resizeHandle.setPointerCapture(e.pointerId);
        e.stopPropagation();
    });

    resizeHandle.addEventListener('pointermove', (e) => {
        if (!isResizing) return;
        const dx = e.clientX - startPos.x;
        const dy = e.clientY - startPos.y;
        blackboard.style.width = `${startSize.w + dx}px`;
        blackboard.style.height = `${startSize.h + dy}px`;
    });

    resizeHandle.addEventListener('pointerup', (e) => {
        isResizing = false;
        resizeHandle.releasePointerCapture(e.pointerId);
    });

    // --- Capture & Download Logic ---
    btnCapture.addEventListener('click', async () => {
        // フラッシュエフェクト
        const flash = document.createElement('div');
        flash.style.position = 'fixed';
        flash.style.top = '0';
        flash.style.left = '0';
        flash.style.width = '100vw';
        flash.style.height = '100vh';
        flash.style.zIndex = '9999';
        flash.className = 'flash-effect';
        document.body.appendChild(flash);
        setTimeout(() => flash.remove(), 400);

        // 解像度合わせ
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');

        // 1. ビデオを描画
        // ズーム（Transform）を考慮する場合
        const zoom = parseFloat(zoomInput.value);
        if (zoom > 1) {
            const sw = video.videoWidth / zoom;
            const sh = video.videoHeight / zoom;
            const sx = (video.videoWidth - sw) / 2;
            const sy = (video.videoHeight - sh) / 2;
            ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
        } else {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        }

        // 2. 黒板（HTML要素）をCanvasに描画するために、一時的な簡易描画
        // DOM to Canvasは複雑なので、ここでは必要な情報（テキスト）をCanvasで再構成する
        const bbRect = blackboard.getBoundingClientRect();
        const wrapperRect = document.querySelector('.camera-layer').getBoundingClientRect();

        // 相対位置の計算
        const relX = (bbRect.left / wrapperRect.width) * canvas.width;
        const relY = (bbRect.top / wrapperRect.height) * canvas.height;
        const relW = (bbRect.width / wrapperRect.width) * canvas.width;
        const relH = (bbRect.height / wrapperRect.height) * canvas.height;

        // 黒板の背景描画
        ctx.fillStyle = "#4a3728"; // 枠
        ctx.fillRect(relX, relY, relW, relH);
        ctx.fillStyle = "#1e3a2f"; // 黒板面
        ctx.fillRect(relX + 4, relY + 4, relW - 8, relH - 8);

        // テキスト情報を取得
        const num = document.getElementById('input-number').value;
        const loc = document.getElementById('input-location').value;
        const status = document.getElementById('input-status').value;
        const site = document.getElementById('input-site').value;

        ctx.fillStyle = "white";
        ctx.font = `bold ${relH * 0.15}px sans-serif`;
        const padding = relW * 0.05;

        ctx.fillText(`連番: ${num}`, relX + padding, relY + relH * 0.25);
        ctx.fillText(`場所: ${loc}`, relX + padding, relY + relH * 0.45);
        ctx.fillText(`状態: ${status}`, relX + padding, relY + relH * 0.65);
        ctx.fillText(`現場: ${site}`, relX + padding, relY + relH * 0.85);

        // ダウンロード
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const filename = `${num}_${site}_${loc}_${status}_${timestamp}.jpg`;

        const link = document.createElement('a');
        link.download = filename;
        link.href = canvas.toDataURL('image/jpeg', 0.9);
        link.click();

        // トースト表示
        toast.className = "";
        setTimeout(() => toast.className = "toast-hidden", 2000);
    });

    startCamera();
});
