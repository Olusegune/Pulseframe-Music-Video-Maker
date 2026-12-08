"""Provision the public Demucs model before running offline tests.

Run deliberately during CI setup, never from pytest or an application render.
Demucs verifies downloaded checkpoint hashes. Failure is fatal, not a test skip.
"""
from demucs.pretrained import get_model


def main():
    model = get_model("htdemucs")
    assert "vocals" in model.sources, "htdemucs must include the vocals stem"
    print("Audio-separation test model ready; pytest will run offline.")


if __name__ == "__main__":
    main()
