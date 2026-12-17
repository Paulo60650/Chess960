"""Generate the PWA knight mark at the exact sizes in the web manifest."""
import cairosvg
from pathlib import Path

def logo(scale):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1254 1254">
    <rect width="1254" height="1254" fill="#121129"/>
    <g transform="translate(627 627) scale({scale}) translate(-627 -627)">
      <path fill="#fa7620" d="M286 510Q373 363 419 306Q466 261 718 198Q673 244 623 315Q432 418 286 510ZM240 764L290 576L510 421Q452 506 424 610Z"/>
      <path fill="#fff2d9" fill-rule="evenodd" d="M789 160L775 285Q894 434 979 554L946 637L860 651L836 599L787 578L716 567Q650 554 630 496C590 674 851 710 850 952H397L459 866Q500 809 466 735C415 566 500 386 656 307Q714 222 789 160ZM742 387L802 407Q816 414 833 447L779 432Q763 427 742 387ZM381 982H870L922 1075H331Z"/>
    </g></svg>'''

for size,key in [(180,'180'),(192,'192'),(512,'512'),(512,'mask')]:
    png=cairosvg.svg2png(bytestring=logo(.88 if key=='mask' else 1).encode(),output_width=size,output_height=size)
    Path(f'dist/{key}.png').write_bytes(png)
    Path(f'dist/knight-{key}.png').write_bytes(png)
