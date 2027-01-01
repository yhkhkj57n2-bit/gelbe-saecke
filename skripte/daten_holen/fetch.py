import sys, time, os
from urllib.parse import urlparse
import pyarrow as pa, pyarrow.dataset as ds, pyarrow.compute as pc, pyarrow.fs as fs, pyarrow.parquet as pq
pa.set_io_thread_count(8); pa.set_cpu_count(4)
theme, typ, out = sys.argv[1:4]
REL = "2026-12-16.0"
xmin, ymin, xmax, ymax = map(float, sys.argv[4].split(",")) if len(sys.argv) > 4 else (8.93, 48.465, 9.17, 48.60)   # Ausschnitt in Grad; Sulzau: 8.78,48.41,8.87,48.46
p = urlparse(os.environ["HTTPS_PROXY"])
s3 = fs.S3FileSystem(anonymous=True, region="us-west-2",
                     proxy_options={"scheme": "http", "host": p.hostname, "port": p.port},
                     connect_timeout=30, request_timeout=60)
t = time.time()
base = f"overturemaps-us-west-2/release/{REL}/theme={theme}/type={typ}/"
files = [f.path for f in s3.get_file_info(fs.FileSelector(base)) if f.path.endswith(".parquet")]
print(typ, "files:", len(files), f"{time.time()-t:.1f}s", flush=True)
d = ds.dataset(files, filesystem=s3, format="parquet")
flt = ((pc.field("bbox","xmin") < xmax) & (pc.field("bbox","xmax") > xmin) &
       (pc.field("bbox","ymin") < ymax) & (pc.field("bbox","ymax") > ymin))
tab = d.to_table(filter=flt)
pq.write_table(tab, out)
print(typ, "rows:", tab.num_rows, f"{time.time()-t:.1f}s")
