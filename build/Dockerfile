# The router runtime (Python 3.8, crossbar 20.8.1) is taken, file by file, from
# the 0.2.2 image every AVADO runs. It was built in 2020 from unpinned sources
# and can't be built again the same way: a rebuild gives another router. This
# version only changes who may connect (node/.crossbar/config.json), so
# everything else stays as it is on the boxes.
# The image file is checked by its SHA-256 (the one in AVADO_Installer
# os2/core.lock); its address on IPFS is its hash, so any gateway will do.
FROM --platform=linux/amd64 alpine:3.24@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf AS runtime
ENV IMAGE_CID=QmVEZQLJwqVt8jFpWSEuS8ND6FgppnSaPdbRRPy9whZM9Z \
    IMAGE_SHA256=a9715b6522840f5da1fa321c6de35f6d7da8f728f873de8b592b486b1bc1cfec
COPY unpack-image.sh /
RUN for gateway in http://193.77.62.65:8080 https://ipfs.io https://dweb.link; do \
        wget -T 60 -O /image.tar.xz "$gateway/ipfs/$IMAGE_CID" \
            && echo "$IMAGE_SHA256  /image.tar.xz" | sha256sum -c && break; \
        rm -f /image.tar.xz; \
    done \
    && test -f /image.tar.xz \
    && sh /unpack-image.sh /image.tar.xz /rootfs

FROM --platform=linux/amd64 scratch
COPY --from=runtime /rootfs/ /

ENV PATH=/usr/local/bin:/usr/local/sbin:/usr/sbin:/usr/bin:/sbin:/bin \
    LANG=C.UTF-8 \
    HOME=/node \
    PYTHONUNBUFFERED=1

# The Crossbar.io node: its configuration and the authenticator
COPY --chown=crossbar:crossbar node/ /node/
WORKDIR /node

USER crossbar
EXPOSE 8080 8000

ENTRYPOINT ["crossbar", "start", "--cbdir", "/node/.crossbar"]
