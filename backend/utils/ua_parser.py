"""
Parses raw User-Agent strings into browser, OS, and device type.
Uses basic string matching — no external library required.
"""

def parse_user_agent(user_agent_string: str) -> dict:
    ua = user_agent_string.lower()

    # Browser detection
    if 'edg/' in ua or 'edge/' in ua:
        browser = 'Microsoft Edge'
    elif 'chrome/' in ua and 'chromium' not in ua:
        browser = 'Google Chrome'
    elif 'firefox/' in ua:
        browser = 'Mozilla Firefox'
    elif 'safari/' in ua and 'chrome' not in ua:
        browser = 'Apple Safari'
    elif 'opr/' in ua or 'opera/' in ua:
        browser = 'Opera'
    else:
        browser = 'Unknown Browser'

    # OS detection
    if 'windows nt 10' in ua:
        operating_system = 'Windows 10/11'
    elif 'windows nt 6.3' in ua:
        operating_system = 'Windows 8.1'
    elif 'windows' in ua:
        operating_system = 'Windows'
    elif 'mac os x' in ua or 'macos' in ua:
        operating_system = 'macOS'
    elif 'linux' in ua and 'android' not in ua:
        operating_system = 'Linux'
    elif 'android' in ua:
        operating_system = 'Android'
    elif 'iphone' in ua or 'ipad' in ua:
        operating_system = 'iOS'
    else:
        operating_system = 'Unknown OS'

    # Device type
    if 'mobile' in ua or 'android' in ua or 'iphone' in ua:
        device_type = 'Mobile'
    elif 'ipad' in ua or 'tablet' in ua:
        device_type = 'Tablet'
    else:
        device_type = 'Desktop'

    return {
        'browser': browser,
        'operating_system': operating_system,
        'device_type': device_type,
    }
