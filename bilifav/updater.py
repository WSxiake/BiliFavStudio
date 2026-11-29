"""GitHub release discovery and verified download (never uses Bilibili cookies)."""
from __future__ import annotations
import hashlib
import re
from pathlib import Path
import requests

API = 'https://api.github.com/repos/WSxiake/BiliFavStudio/releases/latest'
RELEASES_API = 'https://api.github.com/repos/WSxiake/BiliFavStudio/releases?per_page=10'

def version_tuple(value: str):
    m = re.fullmatch(r'v?(\d+)\.(\d+)(?:\.(\d+))?', str(value))
    return (int(m[1]), int(m[2]), int(m[3] or 0)) if m else None

def release_info(info, current: str):
    tag = str(info.get('tag_name') or '')
    ver, installed = version_tuple(tag), version_tuple(current)
    if not ver or not installed or info.get('draft') or info.get('prerelease'):
        raise ValueError('发布版本信息不完整')
    name = f'BiliFav-Studio-Setup-{tag}.exe'
    asset = next((x for x in info.get('assets', []) if x.get('name') == name), None)
    expected_url = f'https://github.com/WSxiake/BiliFavStudio/releases/download/{tag}/{name}'
    digest = str((asset or {}).get('digest') or '')
    valid = bool(asset and asset.get('browser_download_url') == expected_url and re.fullmatch(r'sha256:[0-9a-f]{64}', digest) and 0 < int(asset.get('size') or 0) <= 200*1024*1024)
    return {'version': tag, 'available': ver > installed, 'can_install': bool(valid),
            'current': ver == installed, 'downgrade': ver < installed,
            'url': expected_url if valid else '', 'digest': digest if valid else '',
            'size': int(asset['size']) if valid else 0,
            'notes': str(info.get('body') or '')[:4000]}

def latest(current: str):
    response = requests.get(API, timeout=12, headers={'Accept':'application/vnd.github+json'})
    response.raise_for_status()
    return release_info(response.json(), current)

def recent(current: str):
    response = requests.get(RELEASES_API, timeout=12, headers={'Accept':'application/vnd.github+json'})
    response.raise_for_status()
    rows = response.json()
    if not isinstance(rows, list):
        raise ValueError('发布列表格式不正确')
    result = []
    for row in rows:
        try:
            result.append(release_info(row, current))
        except (ValueError, TypeError, KeyError, AttributeError):
            continue
    return result

def download(info, directory: Path):
    directory.mkdir(parents=True, exist_ok=True)
    dest = directory / ('update-' + info['version'] + '.exe')
    temp = dest.with_suffix('.part')
    h, size = hashlib.sha256(), 0
    try:
        with requests.get(info['url'], stream=True, timeout=(10, 45)) as response:
            response.raise_for_status()
            with temp.open('wb') as f:
                for chunk in response.iter_content(1024*128):
                    if not chunk: continue
                    size += len(chunk)
                    if size > info['size']: raise ValueError('安装包大小异常')
                    h.update(chunk); f.write(chunk)
        if size != info['size'] or 'sha256:' + h.hexdigest() != info['digest']:
            raise ValueError('安装包校验失败')
        temp.replace(dest)
        return dest
    finally:
        temp.unlink(missing_ok=True)
