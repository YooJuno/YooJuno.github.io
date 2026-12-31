---
title: "stella_vslam"
slug: "stella-vslam"
date: "2026-12-31"
createdAt: "2026-12-31T17:01:00+09:00"
category: "Perception"
tags:
  - Visual SLAM
  - ORB
  - Mapping
  - Localization
summary: "카메라 투영 모델에 따른 ORB 특징점 추적과 지도 저장. 다른 시점에 촬영한 영상으로 같은 지도에서 카메라 위치를 찾는 과정."
---

**stella_vslam**은 영상 특징점을 추적해 3D 지도를 만들고, 저장한 지도에서 새 영상의 카메라 위치와 회전을 추정하는 [Visual SLAM](/blog/visual-slam/) 시스템이다.

<dl class="algorithm-io">
<dt>분류</dt><dd>특징점 기반 Visual SLAM · 지도 기반 위치 추정</dd>
<dt>입력</dt><dd>단안·스테레오·RGB-D 중 한 가지 영상 입력, 카메라 보정값, 장소 검색용 특징점 사전</dd>
<dt>출력</dt><dd>지도 좌표계 기준 카메라 궤적, 키프레임과 3D 랜드마크를 담은 지도 데이터베이스</dd>
</dl>

OpenVSLAM은 카메라의 투영 모델을 추적·매핑 코드와 분리하고, 이전 촬영에서 만든 지도를 재사용할 수 있게 설계했다. [Sumikura 외, ACM Multimedia 2019](https://arxiv.org/abs/1910.01122) [stella_vslam](https://github.com/stella-cv/stella_vslam)은 2021년 OpenVSLAM에서 갈라져 개발을 이어 온 커뮤니티 포크다.

## 카메라 모델

같은 픽셀 위치라도 렌즈와 영상 형식에 따라 공간에서 바라보는 방향이 다르다. 설정 파일에서 `Camera.setup`은 센서 구성, `Camera.model`은 3D 방향과 픽셀 사이의 투영 방식을 지정한다.

- **perspective** — 핀홀 투영. 초점거리, 주점, 방사·접선 왜곡 계수를 사용한다.
- **fisheye** — 어안 렌즈. 입사각과 영상 중심까지의 거리 관계를 네 개의 왜곡 계수로 보정한다.
- **equirectangular** — 360° 파노라마. 가로 위치를 방위각, 세로 위치를 고도각에 대응시킨다.
- **radial_division** — 반경에 따른 왜곡을 division 모델로 보정한다.

<figure class="post-figure">

![교차로 주변 360° 영상을 가로세로 2대 1의 직사각형으로 펼친 파노라마](./equirectangular-crossing.png)

<figcaption>Equirectangular 영상의 가로축은 360°다. 파노라마 양 끝에 보이는 횡단보도는 실제 공간에서 이어진다. <a href="https://www.mdpi.com/1424-8220/23/12/5560#sensors-23-05560-f015">Lin 외, 그림 15</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

어안 스테레오 영상을 `StereoRectifier`로 정렬할 때는 원본의 `StereoRectifier.model`을 `fisheye`로, 정렬 후의 `Camera.model`을 `perspective`로 지정한다. [공식 카메라 설정](https://stella-cv.readthedocs.io/en/latest/parameters.html#camera) · [스테레오 정렬](https://stella-cv.readthedocs.io/en/latest/parameters.html#stereorectifier)

## 특징점과 지도

1. **특징 추출** — 기본 설정에서는 영상의 모서리 등에서 특징점을 검출하고 주변 밝기 패턴을 ORB 이진 기술자로 표현한다.
2. **자세 추정** — 지도에 있는 3D 랜드마크를 현재 영상으로 투영한다. 예상 위치 주변에서 기술자가 유사한 특징점을 찾고, 관측 위치와 투영 위치의 차이를 줄인다.
3. **키프레임 추가** — 새 시점에서 관측한 특징점을 이웃 키프레임과 연결한다. 단안에서는 시차를 이용해 3D 위치를 삼각측량한다.
4. **로컬 최적화** — 여러 키프레임에서 같은 랜드마크를 관측한 기록을 이용해 카메라 자세와 랜드마크 위치를 함께 조정한다.

<figure class="post-figure">

![실내 회의 공간과 책상 사진 옆에 같은 구역에서 복원한 3D 지도점을 표시한 결과](./openvslam-room-landmarks.png)

<figcaption>OpenVSLAM을 이용한 모바일 매핑 실험. 오른쪽 지도에서는 흰 벽보다 파티션과 책상 모서리를 따라 점들이 모인다. <a href="https://www.mdpi.com/2076-3417/12/7/3653#applsci-12-03653-f009">Song·Kook, 그림 9</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

단안 영상만으로 만든 지도는 절대 축척이 정해지지 않는다. 실제 이동 거리를 m 단위로 구하려면 길이를 아는 기준이 필요하다. [ORB-SLAM 논문 리뷰](/blog/slam-where-am-i/) · [stella_vslam의 특징 추출 설정](https://github.com/stella-cv/stella_vslam/blob/main/src/stella_vslam/system.cc#L40-L56)

## OpenVSLAM 논문 실험

[원 논문 4절, 그림 4·6](https://arxiv.org/pdf/1910.01122#page=4)에서는 Core i7-7820HK와 메모리 32 GB를 장착한 컴퓨터에서 ORB-SLAM2와 OpenVSLAM을 비교했다. 단안과 스테레오에서 한 시퀀스씩 골라 프레임당 평균 추적 시간을 옮겼다.

<div class="post-compact-table">

| 시퀀스 · 입력 | ORB-SLAM2 | OpenVSLAM |
| --- | ---: | ---: |
| EuRoC MH_02 · 단안 | 27.96 ms | 23.84 ms |
| KITTI 05 · 스테레오 | 68.78 ms | 56.32 ms |

</div>

두 구간 모두 원 논문의 OpenVSLAM에서 추적 시간이 짧았다. 이 실험으로는 이후에 개발된 stella_vslam의 처리 속도나 저장 지도에서의 재위치 추정 성공률을 알 수 없다.

<figure class="post-figure post-figure--diagram">

![어안 카메라로 계단과 통로를 지나 출발점으로 돌아온 OpenVSLAM의 경로와 촬영 영상](./fisheye-street.jpg)

<figcaption>OpenVSLAM의 실외 어안 카메라 실험. 측면도에는 계단을 오르내린 높이 차가 나타나고 평면도에는 출발 지점으로 돌아와 루프를 닫은 위치가 표시된다. <a href="https://arxiv.org/pdf/1910.01122#page=5">Sumikura 외, 그림 7</a></figcaption>
</figure>

## 지도 저장과 재사용

stella_vslam의 `run_video_slam`으로 같은 장소에서 두 번 촬영한 영상을 처리하는 예시다. `camera.yaml`은 단안 카메라의 영상 해상도와 보정값을 담은 설정 파일이고, `orb_vocab.fbow`는 장소 검색용 ORB 사전이다.

### 첫 촬영 · 지도 생성

```bash
./run_video_slam -v orb_vocab.fbow -c camera.yaml \
  -m first.mp4 --map-db-out route.msg
```

`--map-db-out`은 실행을 마칠 때 지도 데이터베이스를 저장한다. `route.msg`에는 이후 영상의 특징점과 연결할 수 있는 키프레임과 랜드마크가 들어 있다.

### 재방문 · 위치 추정

```bash
./run_video_slam -v orb_vocab.fbow -c camera.yaml \
  -m revisit.mp4 --map-db-in route.msg --disable-mapping
```

- `--map-db-in` — 기존 지도를 불러와 해당 좌표계에서 자세를 찾는다.
- `--disable-mapping` — 새 키프레임을 지도에 추가하지 않고 카메라 위치를 추정한다.
- `--temporal-mapping` — 임시 키프레임을 추가해 추적을 보완한다. 이 모드를 쓰려면 위 명령의 `--disable-mapping`을 교체한다. 위치 추정과 로컬 최적화에서는 불러온 키프레임을 우선한다.

[공식 실행 예제](https://stella-cv.readthedocs.io/en/latest/example.html) · [지도 로드와 모드 선택 코드](https://github.com/stella-cv/stella_vslam_examples/blob/main/src/run_video_slam.cc#L399-L422)

## 재위치 추정

저장 지도를 불러온 직후나 추적을 놓친 시점에는 현재 영상이 지도 어디에 해당하는지 다시 찾는다.

1. **장소 검색** — ORB 기술자를 사전의 시각 단어로 변환하고, 단어 분포가 비슷한 키프레임을 검색한다.
2. **기하 검증** — 후보 키프레임을 통해 현재 영상의 2D 특징점과 지도의 3D 랜드마크를 짝짓는다. PnP와 RANSAC으로 다수의 대응을 설명하는 카메라 자세를 구한다.
3. **자세 보정** — 추정 자세로 주변 랜드마크를 다시 투영해 대응을 늘린다. 이상치를 제외한 관측이 충분하면 추적을 재개한다.

같은 모양의 문이 이어진 복도에서는 여러 키프레임의 시각 단어가 비슷하다. 문 옆의 표지나 복도 끝의 모서리까지 한 자세에서 일관되게 투영되는지가 후보를 구분하는 근거가 된다.

[재위치 추정 코드](https://github.com/stella-cv/stella_vslam/blob/main/src/stella_vslam/module/relocalizer.cc#L85-L208) · [별도 C++ 구현의 KITTI 02 재위치 추정 실험](/blog/kitti-visual-slam/#visual-relocalization)
