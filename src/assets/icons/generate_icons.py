import os
import math
from PIL import Image, ImageDraw

def create_icon_template():
    return Image.new("L", (256, 256), 0)

def save_icon(mask, path):
    icon_img = Image.new("RGBA", (256, 256), (255, 255, 255, 255))
    icon_img.putalpha(mask)
    
    # Auto-center content based on non-transparent bounding box
    alpha = icon_img.split()[-1]
    bbox = alpha.getbbox()
    if bbox:
        left, top, right, bottom = bbox
        w = right - left
        h = bottom - top
        content = icon_img.crop((left, top, right, bottom))
        
        centered_img = Image.new("RGBA", (256, 256), (0, 0, 0, 0))
        paste_x = (256 - w) // 2
        paste_y = (256 - h) // 2
        centered_img.paste(content, (paste_x, paste_y))
        icon_img = centered_img

    os.makedirs(os.path.dirname(path), exist_ok=True)
    icon_img.save(path, "PNG")
    print(f"Generated and Centered: {path}")


# Icon drawing functions
def draw_users():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    
    # Draw right user (background)
    draw.ellipse((125, 95, 175, 145), fill=255) # Head
    draw.chord((105, 150, 195, 240), 180, 360, fill=255) # Shoulder
    
    # Erase outline for left user to create a gap
    draw.ellipse((70, 55, 150, 135), fill=0)
    draw.chord((45, 115, 175, 245), 180, 360, fill=0)
    
    # Draw left user (foreground)
    draw.ellipse((80, 65, 140, 125), fill=255)
    draw.chord((55, 125, 165, 235), 180, 360, fill=255)
    return mask

def draw_live():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Center dot
    draw.ellipse((116, 158, 140, 182), fill=255)
    # Concentric waves
    draw.arc((90, 122, 166, 198), 210, 330, fill=255, width=12)
    draw.arc((60, 92, 196, 228), 210, 330, fill=255, width=12)
    draw.arc((30, 62, 226, 258), 210, 330, fill=255, width=12)
    return mask

def draw_today():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # 3 bars
    draw.rounded_rectangle((45, 130, 90, 215), radius=8, fill=255)
    draw.rounded_rectangle((105, 60, 150, 215), radius=8, fill=255)
    draw.rounded_rectangle((165, 100, 210, 215), radius=8, fill=255)
    return mask

def draw_calendar():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Border box
    draw.rounded_rectangle((45, 60, 211, 215), radius=16, outline=255, width=12)
    # Binder top filled
    draw.rounded_rectangle((45, 60, 211, 105), radius=16, fill=255)
    draw.rectangle((45, 76, 211, 105), fill=255) # Flat bottom
    # Grid of dots
    for cx in [80, 128, 176]:
        for cy in [135, 165, 195]:
            draw.ellipse((cx-7, cy-7, cx+7, cy+7), fill=255)
    return mask

def draw_late():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Clock circle
    draw.ellipse((38, 38, 218, 218), outline=255, width=12)
    # Center pin
    draw.ellipse((122, 122, 134, 134), fill=255)
    # Hands: 3:00 (one vertical, one horizontal)
    draw.line((128, 128, 128, 75), fill=255, width=12)
    draw.line((128, 128, 175, 128), fill=255, width=12)
    return mask

def draw_early():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Door frame (top, right, bottom)
    draw.line((128, 45, 210, 45), fill=255, width=14)
    draw.line((210, 45, 210, 211), fill=255, width=14)
    draw.line((210, 211, 128, 211), fill=255, width=14)
    # Arrow pointing left (out of the door)
    draw.line((60, 128, 170, 128), fill=255, width=14)
    draw.line((60, 128, 105, 83), fill=255, width=14)
    draw.line((60, 128, 105, 173), fill=255, width=14)
    return mask

def draw_power():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Broken circle
    draw.arc((48, 48, 208, 208), -240, 60, fill=255, width=14)
    # Line
    draw.line((128, 30, 128, 120), fill=255, width=14)
    return mask

def draw_absent():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    draw.line((50, 50, 206, 206), fill=255, width=20)
    draw.line((206, 50, 50, 206), fill=255, width=20)
    return mask

def draw_machine():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Monitor screen: rounded rectangle
    draw.rounded_rectangle((40, 50, 216, 170), radius=12, outline=255, width=12)
    # Stand base
    draw.polygon([(100, 210), (156, 210), (140, 170), (116, 170)], fill=255)
    # Line at base
    draw.line((70, 210, 186, 210), fill=255, width=12)
    return mask

def draw_download():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Arrow pointing down
    draw.line((128, 40, 128, 155), fill=255, width=14)
    draw.line((128, 155, 80, 107), fill=255, width=14)
    draw.line((128, 155, 176, 107), fill=255, width=14)
    # Tray
    draw.line((50, 150, 50, 200), fill=255, width=14)
    draw.line((50, 200, 206, 200), fill=255, width=14)
    draw.line((206, 200, 206, 150), fill=255, width=14)
    return mask

def draw_settings():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Inner circle
    draw.ellipse((88, 88, 168, 168), outline=255, width=16)
    # Teeth (8 small circles around it)
    for i in range(8):
        angle = i * (math.pi / 4)
        cx = 128 + int(56 * math.cos(angle))
        cy = 128 + int(56 * math.sin(angle))
        draw.ellipse((cx-16, cy-16, cx+16, cy+16), fill=255)
    # Erase center to make it look like gear
    draw.ellipse((104, 104, 152, 152), fill=0)
    return mask

def draw_back():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    draw.line((60, 128, 196, 128), fill=255, width=16)
    draw.line((60, 128, 115, 73), fill=255, width=16)
    draw.line((60, 128, 115, 183), fill=255, width=16)
    return mask

def draw_admin():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Ring/Head of key on left
    draw.ellipse((40, 88, 120, 168), outline=255, width=14)
    # Shaft of key pointing right
    draw.line((120, 128, 216, 128), fill=255, width=14)
    # Teeth
    draw.line((180, 128, 180, 165), fill=255, width=14)
    draw.line((200, 128, 200, 165), fill=255, width=14)
    return mask

def draw_sync():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Two arcs representing rotation
    draw.arc((50, 50, 206, 206), 20, 160, fill=255, width=14)
    draw.arc((50, 50, 206, 206), 200, 340, fill=255, width=14)
    # Arrow heads at ends of arcs
    # Arrow 1: at x=202, y=181
    draw.polygon([(190, 190), (220, 180), (200, 150)], fill=255)
    # Arrow 2: at x=54, y=75
    draw.polygon([(66, 66), (36, 76), (56, 106)], fill=255)
    return mask

def draw_search():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Lens circle
    draw.ellipse((50, 50, 160, 160), outline=255, width=14)
    # Handle
    draw.line((145, 145, 215, 215), fill=255, width=16)
    return mask

def draw_info():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Circle
    draw.ellipse((38, 38, 218, 218), outline=255, width=12)
    # Dot of i
    draw.ellipse((120, 75, 136, 91), fill=255)
    # Body of i
    draw.rounded_rectangle((120, 110, 136, 180), radius=4, fill=255)
    return mask

def draw_alert():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Triangle outline
    draw.line((128, 40, 40, 200), fill=255, width=14)
    draw.line((40, 200, 216, 200), fill=255, width=14)
    draw.line((216, 200, 128, 40), fill=255, width=14)
    # Exclamation mark: body
    draw.rounded_rectangle((121, 90, 135, 150), radius=3, fill=255)
    # Exclamation dot
    draw.ellipse((121, 165, 135, 179), fill=255)
    return mask

def draw_phone():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Curved handset
    draw.arc((30, 30, 210, 210), 120, 150, fill=255, width=20)
    # Left speaker
    draw.ellipse((40, 130, 80, 170), fill=255)
    # Right speaker
    draw.ellipse((130, 40, 170, 80), fill=255)
    return mask

def draw_msg():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Bubble body
    draw.rounded_rectangle((40, 50, 216, 170), radius=20, fill=255)
    # Tail
    draw.polygon([(70, 170), (70, 206), (110, 170)], fill=255)
    return mask

def draw_checkmark():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Checkmark line
    draw.line([(60, 130), (110, 180), (200, 80)], fill=255, width=20, joint="round")
    return mask

def draw_check():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    draw.line([(70, 130), (110, 170), (190, 90)], fill=255, width=14, joint="round")
    return mask

def draw_sun():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    draw.ellipse((92, 92, 164, 164), fill=255)
    for i in range(8):
        angle = i * (math.pi / 4)
        x1 = 128 + int(48 * math.cos(angle))
        y1 = 128 + int(48 * math.sin(angle))
        x2 = 128 + int(68 * math.cos(angle))
        y2 = 128 + int(68 * math.sin(angle))
        draw.line((x1, y1, x2, y2), fill=255, width=10)
    return mask

def draw_moon():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Outer moon circle
    draw.ellipse((48, 48, 208, 208), fill=255)
    # Inner offset circle to subtract
    draw.ellipse((85, 32, 245, 192), fill=0)
    return mask

def draw_fingerprint():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Arches
    draw.arc((108, 140, 148, 200), 180, 360, fill=255, width=10)
    draw.arc((88, 110, 168, 200), 180, 360, fill=255, width=10)
    draw.arc((68, 80, 188, 200), 180, 360, fill=255, width=10)
    draw.arc((48, 50, 208, 200), 180, 360, fill=255, width=10)
    # Vertical lines/tails at bottom
    draw.line((108, 170, 108, 210), fill=255, width=10)
    draw.line((148, 170, 148, 210), fill=255, width=10)
    draw.line((88, 155, 88, 210), fill=255, width=10)
    draw.line((168, 155, 168, 210), fill=255, width=10)
    draw.line((68, 140, 68, 210), fill=255, width=10)
    draw.line((188, 140, 188, 210), fill=255, width=10)
    return mask

def draw_user():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    draw.ellipse((96, 60, 160, 124), fill=255) # Head
    draw.chord((50, 135, 206, 250), 180, 360, fill=255) # Shoulders
    return mask

def draw_lock():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Body
    draw.rounded_rectangle((55, 110, 201, 215), radius=16, fill=255)
    # Shackle
    draw.arc((80, 50, 176, 146), 180, 360, fill=255, width=14)
    draw.line((80, 98, 80, 120), fill=255, width=14)
    draw.line((176, 98, 176, 120), fill=255, width=14)
    # Keyhole
    draw.ellipse((118, 140, 138, 160), fill=0)
    draw.polygon([(124, 155), (132, 155), (134, 185), (122, 185)], fill=0)
    return mask

def draw_arrow_right():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    draw.line([(85, 55), (158, 128), (85, 201)], fill=255, width=18, joint="round")
    return mask

def draw_bell():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Top loop/handle
    draw.ellipse((113, 30, 143, 60), outline=255, width=10)
    # Bell dome
    draw.chord((60, 65, 196, 200), 180, 360, fill=255)
    draw.rounded_rectangle((50, 170, 206, 195), radius=8, fill=255)
    # Bell clapper
    draw.ellipse((113, 195, 143, 225), fill=255)
    return mask

def draw_pdf():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Page border lines
    draw.line([(50, 216), (206, 216)], fill=255, width=12) # bottom
    draw.line([(50, 40), (50, 216)], fill=255, width=12) # left
    draw.line([(206, 85), (206, 216)], fill=255, width=12) # right
    draw.line([(50, 40), (160, 40)], fill=255, width=12) # top
    draw.line([(160, 40), (206, 85)], fill=255, width=12) # fold slant
    # Fold flap lines
    draw.line([(160, 40), (160, 85)], fill=255, width=12)
    draw.line([(160, 85), (206, 85)], fill=255, width=12)
    # Text lines
    draw.line([(80, 125), (176, 125)], fill=255, width=12)
    draw.line([(80, 165), (150, 165)], fill=255, width=12)
    return mask

def draw_excel():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Border
    draw.rounded_rectangle((45, 45, 211, 211), radius=16, outline=255, width=12)
    # Grid lines
    draw.line([(45, 100), (211, 100)], fill=255, width=12)
    draw.line([(45, 155), (211, 155)], fill=255, width=12)
    draw.line([(100, 45), (100, 211)], fill=255, width=12)
    draw.line([(155, 45), (155, 211)], fill=255, width=12)
    return mask

def draw_close():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    draw.line([(60, 60), (196, 196)], fill=255, width=16)
    draw.line([(196, 60), (60, 196)], fill=255, width=16)
    return mask

def draw_mail():
    mask = create_icon_template()
    draw = ImageDraw.Draw(mask)
    # Envelope border
    draw.rounded_rectangle((45, 60, 211, 196), radius=12, outline=255, width=12)
    # V Flap lines
    draw.line([(45, 60), (128, 128)], fill=255, width=12)
    draw.line([(211, 60), (128, 128)], fill=255, width=12)
    return mask

# Main mapping of filename to generator function
ICON_GENERATORS = {
    "employee": draw_users,
    "users": draw_users,
    "live": draw_live,
    "today": draw_today,
    "monthly": draw_calendar,
    "calendar": draw_calendar,
    "late": draw_late,
    "early": draw_early,
    "exit": draw_power,
    "logout": draw_power,
    "power": draw_power,
    "absent": draw_absent,
    "machine": draw_machine,
    "download": draw_download,
    "settings": draw_settings,
    "back": draw_back,
    "admin": draw_admin,
    "sync": draw_sync,
    "search": draw_search,
    "info": draw_info,
    "alert": draw_alert,
    "phone": draw_phone,
    "msg": draw_msg,
    "success": draw_checkmark,
    "checkmark": draw_checkmark,
    "check": draw_check,
    "sun": draw_sun,
    "moon": draw_moon,
    "fingerprint": draw_fingerprint,
    "user": draw_user,
    "lock": draw_lock,
    "arrow-right": draw_arrow_right,
    "bell": draw_bell,
    "pdf": draw_pdf,
    "excel": draw_excel,
    "close": draw_close,
    "mail": draw_mail,
}

if __name__ == "__main__":
    current_dir = os.path.dirname(os.path.abspath(__file__))
    for name, generator in ICON_GENERATORS.items():
        mask = generator()
        filepath = os.path.join(current_dir, f"{name}.png")
        save_icon(mask, filepath)
    print("All icons generated successfully!")
