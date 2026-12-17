# -*- coding: utf-8 -*-
# Pack Chrome extension into CRX3 (self-hosted enterprise install).
# Изменено:
#   - ключ берётся из packed/key.pem, если он есть -> ID расширения НЕ меняется;
#   - версия в update.xml берётся из manifest.json.
import hashlib, io, json, os, struct, zipfile
from cryptography.hazmat.primitives.asymmetric import rsa, padding
from cryptography.hazmat.primitives import hashes, serialization

def varint(n):
    out = b''
    while True:
        b = n & 0x7F
        n >>= 7
        if n:
            out += bytes([b | 0x80])
        else:
            out += bytes([b])
            return out

def field(num, data):
    return varint((num << 3) | 2) + varint(len(data)) + data

version = json.load(open('extension/manifest.json', encoding='utf-8'))['version']

# 1. zip extension
zip_buf = io.BytesIO()
with zipfile.ZipFile(zip_buf, 'w', zipfile.ZIP_DEFLATED) as z:
    for root, _, files in os.walk('extension'):
        for f in files:
            p = os.path.join(root, f)
            z.write(p, os.path.relpath(p, 'extension'))
zip_bytes = zip_buf.getvalue()

# 2. RSA key: существующий из packed/key.pem (сохраняет ID) или новый
os.makedirs('packed', exist_ok=True)
if os.path.exists('packed/key.pem'):
    key = serialization.load_pem_private_key(open('packed/key.pem', 'rb').read(), password=None)
else:
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    open('packed/key.pem', 'wb').write(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
pub_der = key.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
crx_id = hashlib.sha256(pub_der).digest()[:16]
ext_id = ''.join(chr(ord('a') + (b >> 4)) + chr(ord('a') + (b & 15)) for b in crx_id)

# 3. signed data
signed_header_data = field(1, crx_id)  # SignedData { crx_id }
signed = b'CRX3 SignedData\x00' + struct.pack('<I', len(signed_header_data)) + signed_header_data + zip_bytes
sig = key.sign(signed, padding.PKCS1v15(), hashes.SHA256())

proof = field(1, pub_der) + field(2, sig)          # AsymmetricKeyProof
header = field(1, proof) + field(10000, signed_header_data)  # CrxFileHeader

crx = b'Cr24' + struct.pack('<II', 3, len(header)) + header + zip_bytes

open('packed/extension.crx', 'wb').write(crx)
open('packed/ext_id.txt', 'w').write(ext_id)

update_xml = f"""<?xml version='1.0' encoding='UTF-8'?>
<gupdate xmlns='http://www.google.com/update2/response' protocol='2.0'>
  <app appid='{ext_id}'>
    <updatecheck codebase='http://38.217.66.12:8080/ext/extension.crx' version='{version}' />
  </app>
</gupdate>
"""
open('packed/update.xml', 'w').write(update_xml)
print('extension id:', ext_id)
print('version:', version)
print('crx size:', len(crx))
