---
title: "NeRF (Neural Radiance Field)"
slug: "nerf"
date: "2026-12-02"
createdAt: "2026-12-02T10:17:34+09:00"
category: "Reconstruction"
tags:
  - NeRF
  - Novel View Synthesis
  - Volume Rendering
  - Camera Pose
summary: "3D 위치와 관측 방향에서 밀도와 색을 추정하는 NeRF. 광선 샘플링, Volume Rendering, 새로운 시점의 화질 평가."
updated: "2026-12-31"
---

**NeRF**는 카메라 자세가 알려진 여러 장의 사진으로 장면의 밀도와 색을 학습한다. 새 시점에서 픽셀마다 광선을 따라 밀도와 색을 누적해 영상을 합성한다. [원 논문][nerf-paper] · [저자들의 렌더링 영상][nerf-demo]

<figure class="post-figure">

![실제로 촬영한 Fern, T-Rex, Orchid 장면. 실제 테스트 사진과 NeRF, LLFF, SRN의 확대 결과를 나란히 비교한다.](./nerf-real-results.webp)

<figcaption>확대 열은 실제 테스트 사진, NeRF, LLFF, SRN 순이다. Fern에서는 잎 사이 배경, T-Rex에서는 갈비뼈와 뒤쪽 난간의 분리를 비교할 수 있다. <a href="https://www.cs.jhu.edu/~misha/ReadingSeminar/Papers/Mildenhall21.pdf#page=6">Mildenhall 외, Communications of the ACM, 그림 6</a>. 게재판 PDF에서 도판만 추출. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

<div id="픽셀-하나에서-출발하기" class="post-heading-anchor" aria-hidden="true"></div>

## 광선과 신경망 입력

카메라 중심에서 각 픽셀을 통과하는 광선을 구한다. [Structure from Motion][sfm-blog]으로 추정한 카메라 자세를 적용하면 여러 사진의 광선을 같은 좌표계에서 표현할 수 있다.

신경망의 입력은 공간 좌표 `(x, y, z)`와 관측 방향을 나타내는 두 각도다.

<figure class="post-figure">

![NeRF 원 논문의 도식. 광선 위 샘플의 위치와 방향을 신경망에 넣어 색과 밀도를 얻고, 색을 합성해 촬영 영상과 비교한다.](./nerf-rendering.webp)

<figcaption>광선의 샘플 좌표와 방향이 왼쪽에서 들어온다. 가운데는 신경망이 예측한 밀도·색과 광선에 따른 밀도의 변화, 오른쪽은 합성한 픽셀과 실제 픽셀의 차이를 보여준다. <a href="https://www.cs.jhu.edu/~misha/ReadingSeminar/Papers/Mildenhall21.pdf#page=2">Mildenhall 외, Communications of the ACM, 그림 2</a>. 게재판 PDF에서 도판만 추출. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

밀도 `σ`는 3D 위치만으로 결정한다. 색은 해당 위치의 특징 벡터와 관측 방향을 함께 사용한다. 이 구조로 카메라가 움직일 때 반사광의 위치와 세기가 달라지는 현상을 표현한다. [논문 3절][nerf-field]

<figure class="post-figure">

![두 시점에서 관측한 배와 수면의 색, 시선 방향에 따른 색 분포](./ship.jpg)

<figcaption>왼쪽 두 사진에서 주황색 원은 선체의 같은 부분을 가리킨다. 오른쪽 구면에서 마름모와 사각형은 이 지점을 관측한 두 방향에 해당한다. <a href="https://arxiv.org/pdf/2003.08934#page=6">Mildenhall 외, 2020, 그림 3</a></figcaption>
</figure>

<div id="잎-사이의-초록과-뒤쪽-벽-섞기" class="post-heading-anchor" aria-hidden="true"></div>

## Volume Rendering

한 광선을 따라 가까운 구간부터 살핀다. 구간의 밀도가 `σ`, 통과하는 길이가 `Δ`라면 그 구간의 불투명도는 `α = 1 − exp(−σΔ)`다. 같은 밀도라도 통과하는 길이가 두 배로 늘면 뒤가 더 가려진다. 예를 들어 `σ = 4 m⁻¹`일 때 길이가 10 cm면 불투명도는 약 0.33, 20 cm면 약 0.55다. [볼륨 렌더링 식][nerf-render]

앞쪽 구간의 불투명도가 0.6이면 뒤쪽으로 빛이 40% 통과한다. 뒤쪽 구간의 불투명도가 0.5일 때 이 구간의 색 기여도는 `0.4 × 0.5 = 0.2`다.

<div class="post-compact-table">

| 구간 | 누적 투과율 | 픽셀 기여도 |
| --- | ---: | ---: |
| 앞쪽 잎 | 1.0 | 1.0 × 0.6 = 0.6 |
| 뒤쪽 잎 | 0.4 | 0.4 × 0.5 = 0.2 |
| 배경 벽 | 0.2 | 0.2 |

</div>

세 색을 각각 60%, 20%, 20%씩 더하면 한 픽셀의 색이 된다. 카메라를 조금 옮겨 앞쪽 잎을 비켜 가면 같은 계산에서 뒤쪽 잎과 벽의 몫이 커진다.

<div id="사진에는-최종-색밖에-없는데" class="post-heading-anchor" aria-hidden="true"></div>

## 다시점 학습

한 픽셀의 RGB만으로는 광선 위에서 어느 위치에 표면이 있는지 결정할 수 없다. 여러 시점의 광선이 같은 3D 위치를 통과하면 각 관측이 그 위치의 밀도와 색을 함께 제약한다.

학습할 때는 여러 사진에서 픽셀을 뽑고 위 계산으로 얻은 색과 원본 RGB의 차이를 줄인다. 모든 사진이 한 장면의 밀도와 색 함수를 공유한다. 원 논문은 먼저 광선 위 64곳을 살피고, 색에 기여하는 구간에 128곳을 더 뽑았다. 빈 공간보다 잎 표면 근처를 자세히 보는 셈이다. 가는 잎맥처럼 빠르게 변하는 패턴을 표현하기 위해 좌표도 여러 주파수의 사인과 코사인 값으로 바꿔 넣었다. [위치 인코딩과 표본 추출][nerf-training]

<figure class="post-figure">

![레고 굴착기 원본과 NeRF 결과, 시선 방향 입력과 위치 인코딩을 각각 제거한 실험](./lego.jpg)

<figcaption>왼쪽부터 원본, 전체 모델, 관측 방향을 뺀 모델, 위치 인코딩을 뺀 모델이다. 마지막 열에서 검은색 궤도의 반복 무늬가 뭉개진다. <a href="https://arxiv.org/pdf/2003.08934#page=7">Mildenhall 외, 2020, 그림 4</a></figcaption>
</figure>

<div id="잘-그린-사진을-어떻게-판단할까" class="post-heading-anchor" aria-hidden="true"></div>

## 화질 평가

촬영한 사진 일부를 학습에서 빼 둔 뒤, 그 카메라 위치에서 영상을 합성한다. 원본과 번갈아 보면 잎 끝이 번졌는지, 배경이 잎에 붙어 따라오는지 확인할 수 있다. 학습에 쓴 두 위치 사이와 촬영 경로에서 멀리 떨어진 위치를 구분해 두면 어느 범위까지 시점을 옮겨도 되는지 알기 쉽다.

원 논문의 전방 촬영 실사 데이터에서 NeRF의 평균 PSNR은 26.50 dB였다. 픽셀 차이를 보는 PSNR에서는 NeRF가 LLFF보다 높았지만, 신경망이 추출한 특징의 차이를 보는 LPIPS에서는 LLFF 쪽 오차가 더 작았다. [논문 표 1][nerf-table]

PSNR과 LPIPS는 합성한 이미지의 화질을 평가한다. 표면의 위치 오차는 기준 깊이나 LiDAR 포인트 클라우드와 별도로 비교해야 한다. [Nerfstudio 형상 내보내기][export]

<div id="내-사진으로-확인하기" class="post-heading-anchor" aria-hidden="true"></div>

## Nerfstudio 실습

Nerfstudio가 설치된 환경에서 이미지 폴더를 준비한다. 예시는 COLMAP으로 카메라 자세를 추정한 뒤 **Nerfacto**로 학습한다. Nerfacto는 실내·실외 촬영 데이터를 위한 Nerfstudio의 NeRF 계열 구현이다. [Nerfstudio 입력 안내][data] · [Nerfacto 구성][nerfacto]

```bash
ns-process-data images --data ./photos --output-dir ./nerf-data
ns-train nerfacto --data ./nerf-data
```

처리가 끝나면 `transforms.json`에 사진별 카메라 자세가 남는다. 뷰어에서 카메라가 모인 위치와 방향을 먼저 본다. 직접 변환하는 경우 [Nerfstudio의 좌표축][conventions]과 COLMAP의 좌표축이 다르다는 점에 주의한다.

[뷰어][nerf-start]에서 카메라 위치를 바꾸며 물체 경계와 반복 무늬가 유지되는지 확인한다. 같은 카메라 자세를 이용해 가우시안을 화면에 투영하는 방법은 [3D Gaussian Splatting][gs-blog]에서 다룬다.

[nerf-paper]: https://arxiv.org/abs/2003.08934
[nerf-demo]: https://www.matthewtancik.com/nerf
[nerf-field]: https://arxiv.org/html/2003.08934#S3
[nerf-render]: https://arxiv.org/html/2003.08934#S4
[nerf-training]: https://arxiv.org/html/2003.08934#S5
[nerf-table]: https://arxiv.org/html/2003.08934#S6.T1
[data]: https://docs.nerf.studio/quickstart/custom_dataset.html
[conventions]: https://docs.nerf.studio/quickstart/data_conventions.html
[nerf-start]: https://docs.nerf.studio/quickstart/first_nerf.html
[export]: https://docs.nerf.studio/quickstart/export_geometry.html
[nerfacto]: https://docs.nerf.studio/nerfology/methods/nerfacto.html
[mip]: https://jonbarron.info/mipnerf/
[zipnerf]: https://jonbarron.info/zipnerf/
[sfm-blog]: https://yoojuno.github.io/blog/structure-from-motion/
[gs-blog]: https://yoojuno.github.io/blog/gaussian-splatting/
