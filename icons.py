from PIL import Image,ImageDraw
import cairosvg,re,base64,io
css=open('node_modules/@lichess-org/chessground/assets/chessground.cburnett.css').read()
svg=base64.b64decode(re.search(r'knight.white[^,]+,([A-Za-z0-9+/=]+)',css)[1])
for s,n in [(192,'192'),(512,'512'),(512,'mask'),(180,'180')]:
 im=Image.new('RGB',(s,s),'#193e35')
 d=ImageDraw.Draw(im)
 w=int(s*(.65 if n=='mask' else .79))
 p=Image.open(io.BytesIO(cairosvg.svg2png(bytestring=svg,output_width=w,output_height=w))).convert('RGBA')
 im.paste(p,((s-w)//2,(s-w)//2),p)
 d.ellipse((s*.68,s*.19,s*.78,s*.29),fill='#f2b365')
 im.save('dist/'+n+'.png')
