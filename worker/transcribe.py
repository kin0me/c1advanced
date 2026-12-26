"""Transcribes one audio file (English). Usage: python -I transcribe.py <file>; prints the text."""
import sys
from faster_whisper import WhisperModel

model = WhisperModel("small.en", device="cpu", compute_type="int8", cpu_threads=2)
segments, _ = model.transcribe(sys.argv[1], language="en", beam_size=3, vad_filter=True, condition_on_previous_text=False,
                               initial_prompt="Um, well, uh, I mean, I think, er, you know.")
print(" ".join(s.text.strip() for s in segments))
