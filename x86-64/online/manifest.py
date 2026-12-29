"""Measure free space on the incoming FAT16 volume used by platform_copy_config."""
import gzip
import hashlib
import json
import os
import struct
from pathlib import Path


def boot_capacity(image):
    with gzip.open(image, 'rb') as stream:
        header = stream.read(512 * 512)
        if header[512:520] != b'EFI PART':
            raise ValueError('Expected GPT')
        for index, expected in enumerate([(512, 66047), (66048, 2163199)]):
            if struct.unpack_from('<QQ', header, 1024 + index * 128 + 32) != expected:
                raise ValueError('Unexpected x86 partition layout')
        boot = stream.read(32 * 1024 * 1024)
        if stream.read(4) != b'hsqs':
            raise ValueError('Expected SquashFS')

    sector, cluster, reserved, copies, entries = struct.unpack_from('<HBHBH', boot, 11)
    fat_size = struct.unpack_from('<H', boot, 22)[0]
    if sector != 512 or boot[54:62].strip() != b'FAT16':
        raise ValueError('Expected FAT16 boot partition')
    data = len(boot) - (reserved + copies * fat_size) * sector - entries * 32
    clusters = data // (sector * cluster)
    fat = struct.unpack_from(f'<{clusters}H', boot, reserved * sector + 4)
    return fat.count(0) * sector * cluster


image = Path('firmware.img.gz')
manifest = {
    'target': 'x86-64-squashfs-efi-1g',
    'version': os.environ['VERSION'],
    'build': int(Path('files/etc/fengci-build').read_text()),
    'size': image.stat().st_size,
    'sha256': hashlib.sha256(image.read_bytes()).hexdigest(),
    'boot_free': boot_capacity(image),
}
Path('manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
