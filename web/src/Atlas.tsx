import React,{useEffect,useRef,useState} from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {places,Place} from './data'
import lines from './rivers.json'
import geo from './geo.json'
export function Atlas({place,pick,site,showRiver}:{place:Place,pick:(s:Place)=>void,site:number,showRiver:(i:number)=>void}){
 const host=useRef<HTMLDivElement>(null), map=useRef<L.Map|null>(null), selected=useRef<L.CircleMarker|null>(null)
 const [error,setError]=useState(false)
 useEffect(()=>{
  if(!host.current)return
  const m=L.map(host.current,{zoomControl:false,scrollWheelZoom:false,minZoom:4,maxZoom:13}).setView([30.9,72.9],5)
  map.current=m
  L.control.zoom({position:'bottomright'}).addTo(m)
  const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'})
  tiles.on('tileerror',()=>setError(true)).addTo(m)
  for(const [,points] of lines)L.polyline(points as L.LatLngTuple[],{color:'#327aba',opacity:.72,weight:2.3,interactive:false}).addTo(m)
  for(const point of places){
    L.circleMarker([point.lat,point.lon],{radius:5,color:'#fff',weight:2,fillColor:'#155e57',fillOpacity:1,bubblingMouseEvents:false}).bindTooltip(point.name).addTo(m).on('click',()=>pick(point))
  }
  geo.sites.forEach((s,i)=>{
    L.marker([s.lat,s.lon],{icon:L.divIcon({className:'river-pin',iconSize:[20,20],html:'<b>≈</b>'}),title:s.name+' flow grid'}).addTo(m).on('click',()=>showRiver(i))
  })
  m.on('click',({latlng})=>{
    if(latlng.lat<22||latlng.lat>38||latlng.lng<60||latlng.lng>84)return
    pick({name:'Map point',lat:+latlng.lat.toFixed(3),lon:+latlng.lng.toFixed(3),country:'Selected coordinates'})
  })
  const obs=new ResizeObserver(()=>m.invalidateSize())
  obs.observe(host.current)
  return ()=>{obs.disconnect();m.remove();map.current=null}
 },[])
 useEffect(()=>{
  const m=map.current
  if(!m)return
  selected.current?.remove()
  selected.current=L.circleMarker([place.lat,place.lon],{radius:12,weight:4,color:'#fff',fillOpacity:1,fillColor:'#e35c34',interactive:false}).addTo(m)
  if(site<0)m.panTo([place.lat,place.lon],{animate:false})
 },[place])
 useEffect(()=>{const s=geo.sites[site];if(map.current){const m=map.current
   m.eachLayer(layer=>{
    if(layer instanceof L.Marker){
     const matched=!!s&&layer.options.title===s.name+' flow grid'
     layer.getElement()?.classList.toggle('activeRiver',matched)
     layer.setZIndexOffset(matched?1000:0)
    }
   })
   selected.current?.setStyle({opacity:s?0:1,fillOpacity:s?0:1})
   if(s)m.panTo([s.lat,s.lon]);else m.panTo([place.lat,place.lon])}},[site,place])
 return <div className="atlas"><div className="map" ref={host} aria-label="Select a weather point or river grid on the map"/><div className="legend">● Weather &nbsp; <b>≈</b> Flow grid &nbsp; <em>●</em> Selected</div>{error&&<small className="warn">Map tiles incomplete. Use the location menu.</small>}</div>
}