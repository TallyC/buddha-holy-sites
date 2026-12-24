import subprocess,os,time,sys,math
# station: (lat0,lat1,lon0,lon1) area to download in 0.02 deg tiles
B={'lumbini':(27.455,27.505,83.255,83.295),'tilaurakot':(27.565,27.585,83.045,83.065),
 'sarnath':(25.365,25.395,83.005,83.045),'rajgir':(24.99,25.04,85.395,85.455),
 'shravasti':(27.50,27.53,82.025,82.065),'sankasya':(27.32,27.35,79.255,79.29),
 'vaishali':(25.975,26.025,85.095,85.145),'kushinagar':(26.725,26.755,83.875,83.915)}
only=sys.argv[1:] or list(B)
for k in only:
    a0,a1,o0,o1=B[k]; os.makedirs(k,exist_ok=True)
    la=a0
    while la<a1-1e-9:
        lo=o0
        while lo<o1-1e-9:
            f=f'{k}/t_{la:.3f}_{lo:.3f}.osm'
            if not os.path.exists(f) or os.path.getsize(f)<200:
                url=f'https://api.openstreetmap.org/api/0.6/map?bbox={lo:.3f},{la:.3f},{min(lo+0.02,o1):.3f},{min(la+0.02,a1):.3f}'
                r=subprocess.run(['curl','-s','-o',f,'-w','%{http_code}','-A','pilgrim-map-study/1.0',url],capture_output=True,text=True)
                print(k,f,r.stdout,os.path.getsize(f) if os.path.exists(f) else 0,flush=True); time.sleep(1)
            lo+=0.02
        la+=0.02
