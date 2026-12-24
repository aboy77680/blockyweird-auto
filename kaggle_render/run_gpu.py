"""Kaggle Free T4 GPU Worker for BlockyWeird Bloxtown-Story-Maker.

Runs on Kaggle's free NVIDIA T4 GPU (20x-30x faster than GitHub Actions CPU):
1. Installs FFmpeg, Blender, Xvfb & Python packages.
2. Pulls latest `aboy77680/blockyweird-auto` repo.
3. Loads API keys/OAuth tokens from Kaggle User Secrets (if configured).
4. Runs `cloud_run.py` with full GPU-accelerated `BLENDER_EEVEE` (`--quality final`, 1080p!).
"""
import os
import subprocess
import sys


def sh(cmd, cwd=None, env=None, display_cmd=None):
    shown = display_cmd if display_cmd is not None else cmd
    print(f">> {shown}", flush=True)
    res = subprocess.run(cmd, shell=True, cwd=cwd, env=env)
    if res.returncode != 0:
        raise RuntimeError(f"Command failed ({res.returncode}): {shown}")


def load_kaggle_secrets():
    """Pull optional secrets from Kaggle Secrets UI into os.environ."""
    secret_names = [
        "GEMINI_API_KEY",
        "GROQ_API_KEY",
        "ELEVENLABS_API_KEY",
        "CLIENT_SECRETS_JSON",
        "TOKEN_JSON",
        "GITHUB_TOKEN",
        "RUN_MODE",
    ]
    try:
        from kaggle_secrets import UserSecretsClient  # type: ignore
        client = UserSecretsClient()
        for name in secret_names:
            try:
                val = client.get_secret(name)
                if val:
                    os.environ[name] = str(val)
            except Exception:
                pass
    except Exception as exc:
        print(f"Kaggle secrets notice: {exc}", flush=True)


def main():
    print("=== BlockyWeird Kaggle T4 GPU Blender Worker ===", flush=True)
    load_kaggle_secrets()

    sh("nvidia-smi || true")
    # System libs only (official Blender tarball below includes precompiled NVIDIA CUDA/OptiX kernels for Tesla T4;
    # Ubuntu's apt-get blender package is famously missing CUDA kernels and falls back to slow CPU rendering!)
    sh("apt-get update -qq && apt-get install -y -qq ffmpeg curl xz-utils libxi6 libxxf86vm1 libxfixes3 libxrender1 libgl1 libegl1 libxkbcommon0 libsm6 libice6 python3-numpy python3-pil")

    blender_dir = "/opt/blender"
    blender_bin = f"{blender_dir}/blender"
    if not os.path.exists(blender_bin):
        sh(
            f"rm -rf {blender_dir} && mkdir -p {blender_dir} && "
            f"curl -sL https://download.blender.org/release/Blender4.0/blender-4.0.2-linux-x64.tar.xz | "
            f"tar -xJ --strip-components=1 -C {blender_dir} && "
            f"ln -sf {blender_bin} /usr/local/bin/blender"
        )
    sh("blender --version")
    sh(
        'blender -b --python-expr "import bpy, time; '
        's=bpy.context.scene; s.render.engine=\'CYCLES\'; '
        'p=bpy.context.preferences.addons[\'cycles\'].preferences; '
        'p.compute_device_type=\'CUDA\'; p.get_devices(); '
        'devs=[(d.name, d.type) for d in p.devices]; '
        'print(\'CYCLES_CUDA_DEVS:\', devs); '
        'cuda=[d for d in p.devices if d.type==\'CUDA\']; '
        '[setattr(d,\'use\', d is cuda[0]) for d in p.devices] if cuda else None; '
        's.cycles.device=\'GPU\'; s.cycles.samples=16; s.cycles.use_denoising=False; '
        's.render.resolution_x=540; s.render.resolution_y=960; s.render.filepath=\'/tmp/gpu_test.png\'; '
        't0=time.time(); bpy.ops.render.render(write_still=True); dt=time.time()-t0; '
        'print(f\'CUDA_TEST_SEC: {dt:.2f}s (device={s.cycles.device})\'); '
        'import sys; sys.exit(0 if cuda else 1)"'
    )

    work_dir = "/kaggle/working/blockyweird-auto"
    gh_tok = os.environ.get("GITHUB_TOKEN", "").strip()
    if os.path.exists(work_dir):
        sh("git pull --rebase origin main || true", cwd=work_dir)
    else:
        repo_url = (
            f"https://x-access-token:{gh_tok}@github.com/aboy77680/blockyweird-auto.git"
            if gh_tok
            else "https://github.com/aboy77680/blockyweird-auto.git"
        )
        sh(
            f"git clone --depth 1 {repo_url} {work_dir}",
            display_cmd=f"git clone --depth 1 https://github.com/aboy77680/blockyweird-auto.git {work_dir}",
        )

    sh(
        f"{sys.executable} -m pip install -q numpy scipy pillow opencv-python-headless soundfile "
        "'pocketsphinx<5.1' edge-tts kokoro-onnx faster-whisper google-api-python-client google-auth-oauthlib yt-dlp"
    )

    run_mode = os.environ.get("RUN_MODE", "short").strip().lower()
    if run_mode not in ("short", "film"):
        run_mode = "short"

    env = dict(os.environ)
    env["RUN_MODE"] = run_mode
    env["APPORT_DISABLE"] = "1"
    env["BLENDER_GPU_MODE"] = "1"
    env["PYTHONUNBUFFERED"] = "1"

    sh(
        f'{sys.executable} -u cloud_run.py --mode "{run_mode}"',
        cwd=work_dir,
        env=env,
    )

    if gh_tok:
        sh('git config user.name "blockyweird-bot"', cwd=work_dir)
        sh('git config user.email "bot@users.noreply.github.com"', cwd=work_dir)
        sh("git pull --rebase origin main || true", cwd=work_dir)
        sh("git add used_topics.json viral_ideas.json channel_learnings.json || true", cwd=work_dir)
        sh('git diff --staged --quiet || git commit -m "chore(gpu): record used topic & channel learnings"', cwd=work_dir)
        sh("git push origin main || true", cwd=work_dir)

    print("=== KAGGLE GPU WORKER DONE ===", flush=True)


if __name__ == "__main__":
    main()
