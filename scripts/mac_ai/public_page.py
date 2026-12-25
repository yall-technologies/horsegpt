"""Reads one public web page. It never reaches this Mac, the home network or any other private address, also not after
a redirect: the name is looked up once, every address must be public, and the connection goes to that same address."""

import http.client
import ipaddress
import socket
import ssl
from urllib.parse import urljoin, urlsplit

AGENT = "Mozilla/5.0 (compatible; PageReader/1.0)"  # names neither the app nor its owner
PORTS = {"http": 80, "https": 443}
REDIRECTS = {301, 302, 303, 307, 308}
MAX_REDIRECTS = 4


class PageRefused(Exception):
    """The address is private, broken or not a web page."""


def public_address(host: str, port: int) -> str:
    try:
        found = {str(info[4][0]) for info in socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)}
    except (OSError, UnicodeError) as error:
        raise PageRefused("the address can't be found") from error
    if not found or not all(_is_public(address) for address in found):
        raise PageRefused("the address is inside a private network")
    return sorted(found, key=lambda address: ":" in address)[0]


def _is_public(address: str) -> bool:
    ip = ipaddress.ip_address(address.split("%")[0])
    inner = getattr(ip, "ipv4_mapped", None) or getattr(ip, "sixtofour", None)
    return ip.is_global and not ip.is_multicast and (inner is None or inner.is_global)


def _open(url: str, wait: int) -> tuple[http.client.HTTPConnection, http.client.HTTPResponse]:
    parts = urlsplit(url)
    if (
        parts.scheme not in PORTS
        or not parts.hostname
        or parts.username
        or parts.port not in (None, PORTS[parts.scheme])
    ):
        raise PageRefused("not a plain web address")
    port = PORTS[parts.scheme]
    sock = socket.create_connection((public_address(parts.hostname, port), port), timeout=wait)
    if parts.scheme == "https":
        sock = ssl.create_default_context().wrap_socket(sock, server_hostname=parts.hostname)
    link = http.client.HTTPConnection(parts.hostname, port, timeout=wait)
    link.sock = sock
    path = (parts.path or "/") + (f"?{parts.query}" if parts.query else "")
    link.request(
        "GET",
        path,
        headers={"Host": parts.hostname, "User-Agent": AGENT, "Accept": "text/html", "Accept-Encoding": "identity"},
    )
    return link, link.getresponse()


def read_page(url: str, wait: int, max_bytes: int) -> str:
    for _ in range(MAX_REDIRECTS + 1):
        link, reply = _open(url, wait)
        try:
            if reply.status in REDIRECTS and reply.getheader("Location"):
                url = urljoin(url, reply.getheader("Location", ""))
                continue
            kind = reply.headers.get_content_type()
            if reply.status != http.client.OK or kind not in ("text/html", "text/plain", "application/xhtml+xml"):
                raise PageRefused(f"answered {reply.status} {kind}")
            return reply.read(max_bytes).decode(reply.headers.get_content_charset() or "utf-8", "replace")
        finally:
            link.close()
    raise PageRefused("too many redirects")
