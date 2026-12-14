"""Check public-client denial on the isolated staging project, without any account."""
import json
import re
import urllib.error
import urllib.request
from pathlib import Path


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def main():
    config = json.loads((Path(__file__).resolve().parents[1] / "output/player/config.json").read_text())
    origin = "https://xjhikjtwxucpzewlferh.supabase.co"
    key = config.get("publishableKey", "")
    if config.get("origin", origin) != origin or not re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]{16,}", key):
        raise SystemExit("Missing isolated staging publishable configuration")
    client = urllib.request.build_opener(NoRedirect)
    read = {"act": "read", "k": None, "p": {}}
    for path in ["practice_hub", "practice_cup", "practice_center", "practice_staff_eligible", "staff_hub", "practice_store", "staff_store_report"]:
        payload = {} if path == "practice_staff_eligible" else read
        req = urllib.request.Request(
            origin + "/rest/v1/rpc/" + path,
            data=json.dumps(payload).encode(),
            headers={"apikey": key, "Content-Type": "application/json"},
        )
        try:
            with client.open(req, timeout=15):
                raise SystemExit("Unexpected anonymous access on " + path)
        except urllib.error.HTTPError as error:
            if error.code not in [401, 403] or json.loads(error.read()).get("code") != "42501":
                raise SystemExit("Unexpected response on " + path + " HTTP " + str(error.code))
            print(path, error.code, "access denied")


if __name__ == "__main__":
    main()
