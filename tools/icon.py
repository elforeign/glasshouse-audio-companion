from PIL import Image,ImageDraw
for file,n in [('icon',80),('largeIcon',130)]:
 im=Image.new('RGBA',(520,520));d=ImageDraw.Draw(im)
 d.rounded_rectangle((0,0,519,519),112,'#91efdb')
 d.rounded_rectangle((66,107,454,364),45,outline='#102332',width=31)
 for i,h in enumerate([48,94,144,74,42]):
  x=148+i*56
  d.rounded_rectangle((x-13,236-h/2,x+13,236+h/2),12,'#102332')
 d.rounded_rectangle((167,391,353,419),14,'#102332')
 im.resize((n,n),Image.Resampling.LANCZOS).save('app/'+file+'.png')
