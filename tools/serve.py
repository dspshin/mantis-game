#!/usr/bin/env python3
import http.server,socketserver,sys,os,functools
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'));port=int(sys.argv[1]) if len(sys.argv)>1 else 8765
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map={**http.server.SimpleHTTPRequestHandler.extensions_map,'.js':'text/javascript','.bin':'application/octet-stream'}
    def end_headers(s): s.send_header('Cache-Control','no-store');super().end_headers()
    def log_message(s,*a): pass
class S(socketserver.ThreadingMixIn,http.server.HTTPServer): daemon_threads=True;allow_reuse_address=True;request_queue_size=256
S(('127.0.0.1',port),H).serve_forever()
