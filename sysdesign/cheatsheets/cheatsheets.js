// 🖼 Cheat sheets (Adi, 2026-12-23): his own cheat sheet images, searchable by the text inside them.
// To add one:
//   1. Put the image in this folder as a .webp (about 1300px wide, quality ~80 keeps it near 130 KB).
//   2. Add an entry below: file, title, tags, and the image's text typed out in `text`.
//      Search matches title + tags + text, so type out every word worth finding.
// No build step and no CSP change: this is a plain script loaded by ../cheat-sheets.html.
const CHEATSHEETS = [
  {
    file: 'cidr-subnetting.webp',
    title: 'CIDR & subnetting',
    tags: ['networking', 'ip', 'cidr', 'subnet', 'ipv4'],
    added: '2026-12-23',
    text: `What does CIDR mean? 192.168.1.0/24: 24 network bits (identify network), 8 host bits (addresses inside).
Key formulas: 1 Host bits = 32 - CIDR prefix. 2 Total IPs = 2^host bits. 3 Usable hosts = 2^host bits - 2.
4 Borrowed bits = New prefix - Original. 5 Subnets = 2^borrowed bits. 6 New host bits = 32 - New prefix.
Example: divide /24 into /26 subnets. Original network 192.168.1.0/24 = 256 IPs (254 usable).
Increase prefix from 24 to 26 (borrow 2 bits). Result: 4 subnets:
192.168.1.0/26, 192.168.1.64/26, 192.168.1.128/26, 192.168.1.192/26, each 64 IPs (62 usable).
Mental model: /24 your network becomes /26, 4 smaller networks.
Quick tips: /24 = one network, 256 IPs (254 usable). Increase prefix to create subnets. Decrement prefix to get a bigger network.`,
  },
  {
    file: 'utf8-encoding.webp',
    title: 'UTF-8 encoding: the complete mental map',
    tags: ['encoding', 'utf-8', 'unicode', 'ascii', 'bytes', 'go', 'golang'],
    added: '2026-12-23',
    text: `UTF-8 Encoding: The Complete Mental Map. From characters to bytes, in one picture. System & Go perspective.
1 The big picture: computers store bytes, not characters. Characters are human concepts; storage and networks only know 0s and 1s. Hence we need an encoding.
2 The core flow: character 中 -> Unicode code point U+4E2D -> UTF-8 encoding engine (3 bytes) -> bytes (hex) E4 B8 AD -> binary 11100100 10111000 10101101.
3 What is UTF-8? Variable-width encoding representing Unicode characters using 1 to 4 bytes.
ASCII (e.g. A): 1 byte 0xxxxxxx, up to 128 chars. Latin/European (e.g. é): 2 bytes 110xxxxx 10xxxxxx.
East Asian/common (e.g. 中): 3 bytes 1110xxxx 10xxxxxx 10xxxxxx. Emojis/rare (e.g. 😊): 4 bytes 11110xxx 10xxxxxx 10xxxxxx 10xxxxxx.
4 Concrete examples: A U+0041 41 01000001 1 byte. é U+00E9 C3 A9 11000011 10101001 2 bytes.
中 U+4E2D E4 B8 AD 11100100 10111000 10101101 3 bytes. 😊 U+1F60A F0 9F 98 8A 11110000 10011111 10011000 10001010 4 bytes.
5 Why do we need it? Communication: standardized text exchange across networks, OS and protocols.
Storage: compact text storage in databases, files, disk (backward compatible with ASCII).
Interoperability: one universal encoding replacing chaotic regional code pages (Shift-JIS, ISO-8859).
6 How it works internally (variable-width byte rules): 1-byte 0xxxxxxx (7 bits for ASCII). 2-bytes 110xxxxx 10xxxxxx (11 bits).
3-bytes 1110xxxx 10xxxxxx 10xxxxxx (16 bits, e.g. U+4E2D). 4-bytes 11110xxx 10xxxxxx 10xxxxxx 10xxxxxx (21 bits, e.g. emojis).
Notice: the 10xxxxxx continuation byte prefix ensures self-synchronization; never loses track of character boundaries.
7 Go perspective (Golang internals): s := "中" // UTF-8 string. fmt.Println(len(s)) // 3 (len returns byte count).
fmt.Println(utf8.RuneCountInString(s)) // 1 (rune count). fmt.Println(len([]rune(s))) // 1 (slice of int32 code points).
In Go, string is a read-only slice of bytes. len(s) returns bytes, not characters. rune is int32 (alias for Unicode code point).
for _, r := range s { ... } iterates runes (decodes UTF-8).
8 Essential key takeaways: Unicode = code points (abstract character ID: U+4E2D). UTF-8 = byte representation, variable 1-4 byte stream.
ASCII compatibility: every ASCII file is a valid UTF-8 file (0-127). Hex (E4 B8 AD) is just human-readable shorthand for raw binary bytes.
Self-synchronizing: no risk of corruption from mid-stream reading.
9 The 10-second elevator pitch: Unicode identifies WHAT the character is (abstract ID). UTF-8 defines HOW it's encoded into bytes for storage and transmission (1 to 4 bytes, backward-compatible with ASCII).
Golden rule: Unicode is the character ID, UTF-8 is the byte format.`,
  },
]
