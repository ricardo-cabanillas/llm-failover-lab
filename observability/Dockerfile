FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
WORKDIR /app
COPY lab.mjs routing.mjs server.mjs ./
COPY observability/probe.mjs ./observability/
USER 1000:1000
ENV LAB_CONTAINER=1 OBS_DRILL=1
CMD ["node","server.mjs"]
