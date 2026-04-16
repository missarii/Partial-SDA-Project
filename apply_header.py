import os
import re

PUBLIC_DIR = '/home/missari/Documents/sda-revamp/public'
MAIN_HTML = os.path.join(PUBLIC_DIR, 'main.html')

def get_file_content(filepath):
    with open(filepath, 'r', encoding='utf-8') as f:
        return f.read()

def write_file_content(filepath, content):
    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)

def main():
    main_content = get_file_content(MAIN_HTML)
    
    # Extract CSS (approximate string matching based on what we saw)
    css_match = re.search(r'(/\* ---------- HEADER & NAV ---------- \*/.*?)/\* ---------- LAYOUT GRID & rest kept same ---------- \*/', main_content, re.DOTALL)
    footer_css_match = re.search(r'(\.footer-enhanced \{.*?)<!-- Admin Modal -->', main_content, re.DOTALL)
    # Actually wait, footer css is near line 1050 inside <style>? No, we saw it around line 778-838. Let's just extract it via simple split.
    # A better approach for Python is to use regex. Let's extract block between markers.
    
    # 1. Extract the header HTML
    header_html_match = re.search(r'(<header class="header">.*?</header>)', main_content, re.DOTALL)
    header_html = header_html_match.group(1) if header_html_match else ''
    
    # 2. Extract mobile menu
    mobile_menu_match = re.search(r'(<div id="mobileMenu" class="mobile-menu">.*?</div>\s*</div>)', main_content, re.DOTALL)
    mobile_menu_html = mobile_menu_match.group(1) if mobile_menu_match else ''
    
    # 3. Extract footer
    footer_match = re.search(r'(<footer class="footer-enhanced">.*?</footer>)', main_content, re.DOTALL)
    footer_html = footer_match.group(1) if footer_match else ''

    # We also need the admin logic and theme toggle login scripts
    script_match = re.search(r'(<script>\s*// 1\. Mobile Menu Toggle.*?)// 4\. Image Slider', main_content, re.DOTALL)
    scripts_html = script_match.group(1) + "</script>" if script_match else ''

    # Get shared CSS
    css_part1 = re.search(r'(/\* ---------- HEADER & NAV ---------- \*/.*?)/\* ---------- LAYOUT GRID', main_content, re.DOTALL)
    css_part2 = re.search(r'(/\* ---------- POST YOUR AD BUTTON ---------- \*/.*?)/\* ---------- HERO OVERLAY ENHANCEMENTS', main_content, re.DOTALL)
    css_part3 = re.search(r'(\.footer-enhanced \{.*?\}\s*)\</style\>', main_content, re.DOTALL)
    
    shared_css = ""
    if css_part1: shared_css += css_part1.group(1) + "\n"
    if css_part2: shared_css += css_part2.group(1) + "\n"
    if css_part3: shared_css += css_part3.group(1) + "\n"
    # also add some custom fixes for sub-pages to hide the old "Back to dashboard"
    shared_css += "\n.nav-back, .page-header { display: none !important; }\n"
    shared_css += ".layout-wrapper { max-width: 1280px; margin: 0 auto; padding: 0 5vw; }\n"

    # Write shared.css
    write_file_content(os.path.join(PUBLIC_DIR, 'shared.css'), shared_css)
    
    # Subpages list
    subpages = [
        "accommodation.html", "assistive.html", "cleaning.html", "early-childhood.html",
        "employment.html", "gardening.html", "plan-manage.html", "social.html",
        "support.html", "therapy.html", "transport.html"
    ]
    
    print("Header length:", len(header_html))
    print("Footer length:", len(footer_html))
    print("Mobile menu length:", len(mobile_menu_html))
    
    for page in subpages:
        page_path = os.path.join(PUBLIC_DIR, page)
        if not os.path.exists(page_path):
            continue
            
        content = get_file_content(page_path)
        
        # 1. Add shared.css link before </head>
        if '<link rel="stylesheet" href="shared.css">' not in content:
            content = content.replace('</head>', '  <link rel="stylesheet" href="shared.css">\n</head>')
        
        # 2. Insert header and mobile menu right after <body> or <div class="container">
        # In subpages, there is usually `<body>\n\n  <div class="container">`
        # We will replace `<div class="container">` with the new header + container.
        
        if '<header class="header">' not in content:
            # remove old nav-back if we can
            content = re.sub(r'<a href="main\.html" class="nav-back">.*?</a>', '', content, flags=re.DOTALL)
            
            # replace container start
            header_insert = f"{header_html}\n{mobile_menu_html}\n<div class=\"layout-wrapper\">\n<div class=\"container\" style=\"padding-top:20px;\">"
            content = content.replace('<div class="container">', header_insert)
            
        # 3. Insert footer before </body>
        if '<footer class="footer-enhanced">' not in content:
            footer_insert = f"</div>\n</div>\n{footer_html}\n{scripts_html}\n</body>"
            content = content.replace('</body>', footer_insert)
            
        write_file_content(page_path, content)
        print(f"Updated {page}")

if __name__ == '__main__':
    main()
