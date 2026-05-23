"""
test_api_key.py — Verifies the Google API key is valid and working.
Run with: python test_api_key.py
"""

import os
import urllib.request
import urllib.parse
import json
from dotenv import load_dotenv

# Load .env from the backend folder
load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "backend", ".env"))

API_KEY = os.getenv("GOOGLE_API_KEY")

if not API_KEY:
    print("❌ GOOGLE_API_KEY not found in backend/.env")
    exit(1)

print(f"🔑 API Key loaded: {API_KEY[:10]}...{API_KEY[-4:]}  (masked for safety)\n")


def test_geocoding_api():
    """Test the key against Google Geocoding API (free tier)."""
    address = urllib.parse.quote("1600 Amphitheatre Parkway, Mountain View, CA")
    url = f"https://maps.googleapis.com/maps/api/geocode/json?address={address}&key={API_KEY}"

    print("🌐 Testing: Google Geocoding API...")
    try:
        with urllib.request.urlopen(url, timeout=10) as response:
            data = json.loads(response.read().decode())
            status = data.get("status")
            if status == "OK":
                location = data["results"][0]["geometry"]["location"]
                print(f"  ✅ Geocoding API OK — lat: {location['lat']}, lng: {location['lng']}")
            elif status == "REQUEST_DENIED":
                error_msg = data.get("error_message", "No details")
                print(f"  ❌ Request Denied — {error_msg}")
                print("     → The key may not have Geocoding API enabled in GCP Console.")
            else:
                print(f"  ⚠️  Status: {status}")
    except Exception as e:
        print(f"  ❌ Request failed: {e}")


def test_places_api():
    """Test the key against Google Places Text Search."""
    query = urllib.parse.quote("coffee shops in New York")
    url = f"https://maps.googleapis.com/maps/api/place/textsearch/json?query={query}&key={API_KEY}"

    print("\n🌐 Testing: Google Places API...")
    try:
        with urllib.request.urlopen(url, timeout=10) as response:
            data = json.loads(response.read().decode())
            status = data.get("status")
            if status == "OK":
                count = len(data.get("results", []))
                print(f"  ✅ Places API OK — {count} results returned")
            elif status == "REQUEST_DENIED":
                error_msg = data.get("error_message", "No details")
                print(f"  ❌ Request Denied — {error_msg}")
                print("     → The key may not have Places API enabled in GCP Console.")
            else:
                print(f"  ⚠️  Status: {status}")
    except Exception as e:
        print(f"  ❌ Request failed: {e}")


def test_generative_language_api():
    """Test the key against Google Generative Language API (Gemini)."""
    url = f"https://generativelanguage.googleapis.com/v1beta/models?key={API_KEY}"

    print("\n🌐 Testing: Google Generative Language / Gemini API...")
    try:
        with urllib.request.urlopen(url, timeout=10) as response:
            data = json.loads(response.read().decode())
            models = [m["name"] for m in data.get("models", [])]
            if models:
                print(f"  ✅ Gemini API OK — available models: {', '.join(models[:3])}...")
            else:
                print("  ⚠️  No models returned but key was accepted.")
    except urllib.error.HTTPError as e:
        body = json.loads(e.read().decode())
        msg = body.get("error", {}).get("message", str(e))
        print(f"  ❌ HTTP {e.code} — {msg}")
    except Exception as e:
        print(f"  ❌ Request failed: {e}")


if __name__ == "__main__":
    print("=" * 55)
    print("  Google API Key Validation Test")
    print("=" * 55)
    test_geocoding_api()
    test_places_api()
    test_generative_language_api()
    print("\n" + "=" * 55)
    print("Done. Check results above.")
    print("If you see ❌ REQUEST_DENIED, enable the API at:")
    print("  https://console.cloud.google.com/apis/library")
    print("=" * 55)
