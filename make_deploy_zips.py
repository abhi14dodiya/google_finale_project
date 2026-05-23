"""
Run this script to create two deployment zips:
  - crowdsense-backend.zip
  - crowdsense-frontend.zip

Usage:  python make_deploy_zips.py
"""
import zipfile, os, shutil, pathlib

ROOT = pathlib.Path(__file__).parent

EXCLUDE = {
    "__pycache__", ".pytest_cache", ".git", "node_modules",
    ".next", "venv", ".venv", "*.pyc", ".env", "dist",
    ".DS_Store", "*.log",
}

def should_skip(path: pathlib.Path) -> bool:
    for part in path.parts:
        if part in EXCLUDE or part.startswith("."):
            return True
    return False

def zip_dir(folder: pathlib.Path, out_name: str):
    out = ROOT / out_name
    if out.exists():
        out.unlink()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
        for f in folder.rglob("*"):
            rel = f.relative_to(folder)
            if should_skip(rel):
                continue
            if f.is_file():
                zf.write(f, rel)
                print(f"  + {rel}")
    print(f"\n✅ Created: {out_name}  ({out.stat().st_size // 1024} KB)\n")

print("📦 Zipping backend...")
zip_dir(ROOT / "backend", "crowdsense-backend.zip")

print("📦 Zipping frontend...")
zip_dir(ROOT / "frontend", "crowdsense-frontend.zip")

print("Done! Upload both .zip files to Google Cloud Shell.")
