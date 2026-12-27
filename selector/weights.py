"""Immutable, file-level provenance for the three CPU readers."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Checkpoint:
    size: str
    revision: str
    digest: str

    @property
    def filename(self) -> str:
        return f"Qwen3-{self.size}-Q8_0.gguf"

    @property
    def url(self) -> str:
        base = f"https://huggingface.co/Qwen/Qwen3-{self.size}-GGUF"
        return f"{base}/resolve/{self.revision}/{self.filename}"


READERS = {
    size: Checkpoint(size, revision, digest)
    for size, revision, digest in [
        (
            "0.6B",
            "23749fefcc72300e3a2ad315e1317431b06b590a",
            "9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031",
        ),
        (
            "1.7B",
            "90862c4b9d2787eaed51d12237eafdfe7c5f6077",
            "061b54daade076b5d3362dac252678d17da8c68f07560be70818cace6590cb1a",
        ),
        (
            "4B",
            "bc640142c66e1fdd12af0bd68f40445458f3869b",
            "8c2f07f26af9747e41988551106f149b03eb9b5cb6df636027b6bf6278473300",
        ),
    ]
}
PRIMARY = READERS["1.7B"]
