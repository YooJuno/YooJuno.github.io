---
title: "Yocto 레이어와 이미지 레시피"
slug: "yocto-image-build-basics"
date: "2026-11-23"
updated: "2026-12-04"
createdAt: "2026-11-23T03:35:52+09:00"
category: "개발 환경·배포"
tags: [Yocto, BitBake, Linux, QEMU]
summary: "QEMU용 Linux 이미지를 빌드하고 전용 레시피에 패키지를 추가한다."
---

Yocto로 Linux 이미지를 만들 때는 기기에 처음부터 들어갈 패키지를 빌드 과정에서 정한다. BitBake가 레시피와 설정을 읽어 필요한 패키지를 빌드하고 루트 파일시스템을 구성한다. 여기서는 QEMU용 최소 이미지에 `strace`를 넣는다. [Yocto Project 구성 요소](https://docs.yoctoproject.org/5.0.17/overview-manual/concepts.html#yocto-project-components).

## 빌드 구성

| 구성 | 역할 |
| --- | --- |
| 레이어 | 관련 레시피와 설정을 묶는 단위. `conf/bblayers.conf`에서 사용할 레이어를 고른다. |
| 레시피 | `.bb` 파일로 소스와 빌드 방법을 정의한다. 하나의 레시피가 여러 패키지를 만들 수 있다. |
| 이미지 레시피 | 루트 파일시스템에 어떤 패키지를 넣을지 정의한다. |
| `MACHINE` | 커널과 기기별 설정이 적용될 대상. 같은 이미지 레시피도 다른 대상으로 빌드할 수 있다. |

## QEMU 이미지 예제

지원되는 Linux 호스트에서 [Yocto 5.0 Quick Build](https://docs.yoctoproject.org/5.0.17/brief-yoctoprojectqs/index.html)에 따라 호스트 의존성과 Poky 소스를 준비한다. Poky 소스 루트에서 환경을 연다.

```bash
source oe-init-build-env build-qemu
```

생성된 `conf/local.conf`에서 `MACHINE`을 지정하고, 실습용으로 `strace`를 넣는다. `:append` 값의 앞 공백도 포함한다. 이 설정은 현재 빌드 디렉터리의 다른 이미지에도 적용되므로, 특정 이미지에만 계속 넣을 패키지는 별도의 이미지 레시피로 관리한다. [이미지에 패키지 추가](https://docs.yoctoproject.org/5.0.17/dev-manual/customizing-images.html#customizing-images-using-local-conf).

```bitbake
MACHINE = "qemux86-64"
IMAGE_INSTALL:append = " strace"
```

```bash
bitbake-layers show-layers
bitbake core-image-minimal
runqemu qemux86-64 core-image-minimal ext4 nographic
```

산출물은 기본 설정에서 `tmp/deploy/images/qemux86-64/`에 생긴다. 빌드 직후에는 해당 이미지의 `.manifest` 파일로 설치된 패키지를 확인할 수 있다. QEMU가 부팅되면 게스트에서 `strace -V`를 실행한다. 실제 보드에서 부팅과 장치 드라이버를 확인할 때는 그 보드의 BSP와 배포 절차를 사용한다. [Yocto QEMU 실행 옵션](https://docs.yoctoproject.org/5.0.17/dev-manual/qemu.html).

## 특정 이미지에만 strace 넣기

`strace`를 디버깅용 이미지에만 넣으려면 앞에서 추가한 `IMAGE_INSTALL:append` 줄을 `conf/local.conf`에서 지운다. `MACHINE`은 유지한다. 같은 빌드 디렉터리에서 새 레이어를 만들고 등록한다.

```bash
bitbake-layers create-layer ../meta-demo
bitbake-layers add-layer ../meta-demo
mkdir -p ../meta-demo/recipes-core/images
```

`../meta-demo/recipes-core/images/core-image-lab.bb`를 만든다. 기존 최소 이미지의 설정을 읽고 이 이미지에만 패키지를 추가한다.

```bitbake
require recipes-core/images/core-image-minimal.bb

SUMMARY = "Minimal QEMU image with strace"
IMAGE_INSTALL:append = " strace"
```

```bash
bitbake core-image-lab
runqemu qemux86-64 core-image-lab ext4 nographic
```

`core-image-lab`의 `.manifest`에서 `strace`를 찾아보고 게스트에서도 `strace -V`를 실행한다. 기본 이미지와 비교할 때는 전역 설정을 지운 상태에서 `core-image-minimal`도 다시 빌드한 뒤 각 이미지의 manifest를 대조한다. [레이어 생성과 등록](https://docs.yoctoproject.org/5.0.17/dev-manual/layers.html), [커스텀 이미지 레시피](https://docs.yoctoproject.org/5.0.17/dev-manual/customizing-images.html#customizing-images-using-custom-bb-files).
