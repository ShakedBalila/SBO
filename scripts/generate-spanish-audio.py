"""Build the bundled lesson MP3s from local ONNX models. No runtime API calls."""

import argparse
import io
import json
import re
import subprocess
import unicodedata
import wave
from pathlib import Path

import imageio_ffmpeg
import numpy as np
import onnxruntime as ort
from phoonnx import TTSVoice
from renikud_onnx import G2P


ROOT = Path(__file__).resolve().parents[1]
SPANISH_WORDS = {
    "Me regala": "מֶה רֶגָלָה",
    "Parce": "פַּארְסֶה",
    "quiubo": "קיוּבּוֹ",
    "qué hubo": "קֶה אוּבּוֹ",
    "chimba": "צ׳ימבה",
    "bacano": "בקאנו",
    "Te llamás": "טֶה יאמַס",
    "voseo": "בוֹסֶאוֹ",
    "Qué pena": "קֶה פֶּנָה",
    "Repetís": "רֶפֶּטִיס",
    "vos": "בוֹס",
    "Cafecito": "קפסיטו",
    "Qué padre": "קֶה פאדרֶה",
    "me late": "מֶה לאטֶה",
    "Mande": "מאנדֶה",
}
SPANISH_PATTERN = re.compile("|".join(re.escape(word) for word in SPANISH_WORDS))


class HebrewVoice:
    def __init__(self, model_dir):
        self.config = json.loads((model_dir / "he_IL-noa-medium.onnx.json").read_text(encoding="utf-8"))
        options = ort.SessionOptions()
        options.intra_op_num_threads = 2
        self.voice = ort.InferenceSession(
            str(model_dir / "he_IL-noa-medium.onnx"),
            sess_options=options,
            providers=["CPUExecutionProvider"],
        )
        self.g2p = G2P(model_dir / "renikud.onnx")

    def synthesize_wav(self, text, wav):
        # The pronunciation model consumes unpointed Hebrew.
        spoken = SPANISH_PATTERN.sub(lambda match: SPANISH_WORDS[match[0]], text)
        spoken = re.sub(r"[\u0591-\u05bd\u05bf-\u05c7]", "", unicodedata.normalize("NFD", spoken))
        spoken = spoken.replace("־", " ").replace(";", ",")
        graphemes = unicodedata.normalize("NFD", self.g2p.phonemize(spoken))
        mapping = self.config["phoneme_id_map"]
        ids = [*mapping["^"], *mapping["_"]]
        for character in graphemes:
            if character in mapping:
                ids.extend(mapping[character])
                ids.extend(mapping["_"])
        ids.extend(mapping["$"])
        scales = self.config["inference"]
        signal = self.voice.run(None, {
            "input": np.array([ids], dtype=np.int64),
            "input_lengths": np.array([len(ids)], dtype=np.int64),
            "scales": np.array([scales["noise_scale"], scales["length_scale"], scales["noise_w"]], dtype=np.float32),
            "sid": np.array([self.config["default_speaker_id"]], dtype=np.int64),
        })[0].ravel()
        wav.setframerate(self.config["audio"]["sample_rate"])
        wav.setnchannels(1)
        wav.setsampwidth(2)
        peak = max(float(np.max(np.abs(signal))), 0.01)
        wav.writeframes((signal / peak * 28000).astype("<i2").tobytes())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model_directory", type=Path)
    parser.add_argument("--only", help="Generate a single clip by ID.")
    args = parser.parse_args()
    args.model_directory = args.model_directory.resolve()
    catalog = subprocess.check_output([
        "node", "--experimental-strip-types", "--input-type=module", "-e",
        "import {audioEntries} from './src/lib/spanish/catalog.ts'; console.log(JSON.stringify(audioEntries()));",
    ], cwd=ROOT, encoding="utf-8")
    lines = [line for line in json.loads(catalog) if not args.only or line["id"] == args.only]
    if not lines:
        parser.error("No matching clip IDs.")

    voices = {}
    for language in {line["lang"] for line in lines}:
        if language == "he":
            voices[language] = HebrewVoice(args.model_directory)
            continue
        filename = "dii_es-CO" if language == "es-CO" else "es_MX-ald-medium"
        suffix = ".piper.json" if language == "es-CO" else ".onnx.json"
        voices[language] = TTSVoice.load(
            str(args.model_directory / (filename + ".onnx")),
            config_path=str(args.model_directory / (filename + suffix)),
        )

    output = ROOT / "public" / "spanish" / "audio"
    output.mkdir(parents=True, exist_ok=True)
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    for line in lines:
        raw = io.BytesIO()
        with wave.open(raw, "wb") as wav:
            voices[line["lang"]].synthesize_wav(line["text"], wav)
        with wave.open(io.BytesIO(raw.getvalue()), "rb") as wav:
            if wav.getnframes() < wav.getframerate() / 4:
                raise ValueError("Unexpectedly short clip: " + line["id"])
        subprocess.run([
            ffmpeg, "-nostdin", "-loglevel", "error", "-y", "-f", "wav", "-i", "pipe:0",
            "-map_metadata", "-1", "-ac", "1", "-ar", "24000", "-b:a", "48k",
            str(output / (line["id"] + ".mp3")),
        ], input=raw.getvalue(), check=True)
    print(f"Generated {len(lines)} lesson clips.")


if __name__ == "__main__":
    main()
